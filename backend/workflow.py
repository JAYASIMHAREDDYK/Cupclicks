"""A persisted screening run driven by six LangGraph agents."""

import asyncio
from dataclasses import dataclass
from pathlib import PurePath
import time
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from backend.agents.extraction import ExtractionInput, extract
from backend.agents.job import analyze_job, apply_overrides
from backend.agents.matching import ContextBatcher, MatchingInput, match
from backend.agents.ranking import RankingInput, compare_rankings, rank
from backend.agents.report import ReportInput, report_batch
from backend.agents.validation import ValidationResult, validate_job, validate_profile
from backend.schemas import CandidateMatches, CandidateProfile, JobRequirements, Ranking, RankingsResponse, ScoringWeights
from backend.services.codex_provider import InferenceError
from backend.services.documents import ResumeText, parse_resume, redact
from backend.storage import default_metrics, utc_now

PROFILE_VERSION = "resume-validation-v3"


@dataclass(frozen=True)
class Unverified:
    cache_key: str
    source: ResumeText
    profile: CandidateProfile


class State(TypedDict, total=False):
    extracted: dict[str, Unverified]
    cached: dict[str, CandidateProfile]
    raw_requirements: JobRequirements
    requirements: JobRequirements
    retries: dict[str, ValidationResult]
    profiles: dict[str, CandidateProfile]
    matches: dict[str, CandidateMatches]
    rankings: list[Ranking]
    reports: dict[str, dict]


class EvaluationRun:
    def __init__(self, store, provider, embeddings, version):
        self.store, self.provider, self.embeddings = store, provider, embeddings
        self.version = version
        self.job = store.get("job", version["jobId"])
        self.previous = store.get("results", f'{version["evaluationId"]}:{version["previousVersion"]}')
        self.metrics = default_metrics(version)
        self.started = {}
        self.failures = {}
        self.parse_slots = asyncio.Semaphore(2)
        self.clock = time.monotonic()

    def _emit(self, kind, *, agent=None, candidate=None, duration=None, error=None, results=None):
        record = self._agent(agent) if agent else None
        total = self.metrics["counts"]
        for field in ("inferenceCalls", "inferenceCacheHits", "profileCacheHits", "inferenceLatencyMs"):
            total[field] = sum(row["counts"][field] for row in self.metrics["agents"])
        total["processedCandidates"] = max(row["counts"]["processedCandidates"] for row in self.metrics["agents"])
        self.store.event(self.version, kind, agent=agent, candidate=candidate, duration=duration,
                         error=error, counts=record["counts"] if record else total,
                         metrics=self.metrics, results=results)

    def _agent(self, name):
        return next(row for row in self.metrics["agents"] if row["agent"] == name)

    def begin(self, name):
        self.started[name] = time.monotonic()
        self._agent(name)["status"] = "running"
        self._emit("agent_started", agent=name)

    def done(self, name, error=None):
        duration = round((time.monotonic() - self.started[name]) * 1000)
        record = self._agent(name)
        record.update(status="failed" if error else "completed", durationMs=duration)
        self._emit("agent_failed" if error else "agent_completed", agent=name, duration=duration, error=error)

    def progress(self, name, candidate=None):
        self._agent(name)["counts"]["processedCandidates"] += 1
        self._emit("agent_progress", agent=name, candidate=candidate)

    def profile_cache_hit(self, name, candidate):
        self._agent(name)["counts"]["profileCacheHits"] += 1
        self._emit("agent_cache_hit", agent=name, candidate=candidate)

    def infer(self, agent, candidate=None):
        async def infer(instructions, data, schema):
            def observe(metric):
                counts = self._agent(agent)["counts"]
                if metric.cache_hit:
                    counts["inferenceCacheHits"] += 1
                    self._emit("agent_cache_hit", agent=agent, candidate=candidate)
                else:
                    counts["inferenceCalls"] += 1
                    counts["inferenceLatencyMs"] += metric.elapsed_ms
                    if metric.retrying:
                        self._emit("agent_retry", agent=agent, candidate=candidate)
            return await self.provider.infer(agent, instructions, data, schema, observe=observe)
        return infer

    def candidate_failure(self, candidate, agent, exc):
        error = exc.as_dict()
        self.failures[candidate] = dict(candidateId=candidate, documentId=candidate, agent=agent, error=error)
        self._emit("agent_failed", agent=agent, candidate=candidate, error=error)

    async def extraction(self, state):
        name = "resume_extraction"
        self.begin(name)
        extracted, cached = {}, {}
        if self.previous is not None:
            for doc_id in self.version["documentIds"]:
                profile = self.previous["profiles"].get(doc_id)
                if profile:
                    cached[doc_id] = CandidateProfile.model_validate(profile)
                    self.profile_cache_hit(name, doc_id)
                else:
                    old = next(row for row in self.previous["rankings"]["candidateFailures"] if row["candidateId"] == doc_id)
                    self.candidate_failure(doc_id, name, InferenceError(**old["error"]))
                self.progress(name, doc_id)
        else:
            async def analyze(doc_id):
                doc = self.store.document(doc_id)
                extension = PurePath(doc["metadata"]["filename"]).suffix.casefold()
                key = f'{PROFILE_VERSION}:{getattr(self.provider, "model", None)}:{extension}:{doc["digest"]}'
                if existing := self.store.get("profile", key):
                    cached[doc_id] = CandidateProfile.model_validate(existing | {"candidateId": doc_id})
                    self.profile_cache_hit(name, doc_id)
                    self.progress(name, doc_id)
                    return
                try:
                    async with self.parse_slots:
                        source = await asyncio.to_thread(parse_resume, doc["metadata"]["filename"], doc["data"])
                    profile = await extract(ExtractionInput(doc_id, source), self.infer(name, doc_id))
                    extracted[doc_id] = Unverified(key, source, profile)
                except InferenceError as exc:
                    self.candidate_failure(doc_id, name, exc)
                self.progress(name, doc_id)
            async with asyncio.TaskGroup() as pool:
                for doc_id in self.version["documentIds"]:
                    pool.create_task(analyze(doc_id))
        self.done(name)
        return {"extracted": extracted, "cached": cached}

    async def jd(self, state):
        name = "job_description"
        self.begin(name)
        try:
            requirements = await analyze_job(self.job["description"], self.infer(name))
        except InferenceError as exc:
            self.done(name, exc.as_dict())
            raise
        self.done(name)
        return {"raw_requirements": requirements}

    def save_profile(self, doc_id, result, cache_key=None):
        data = result.model_dump()
        if cache_key is not None:
            self.store.put("profile", cache_key, data | {"candidateId": "cached"})
        self.store.put("candidate", doc_id, dict(id=doc_id, documentId=doc_id,
                       status="validated", profile=data, error=None))

    async def validation(self, state):
        name = "validation"
        self.begin(name)
        requirements = apply_overrides(
            validate_job(state["raw_requirements"], redact(self.job["description"])), self.job["overrides"],
        )
        profiles = state["cached"].copy()
        retries = {}
        for doc_id, profile in profiles.items():
            self.save_profile(doc_id, profile)
            self.progress(name, doc_id)

        async def validate(doc_id, unverified):
            try:
                outcome = await validate_profile(unverified.profile, unverified.source.pages,
                                                 self.version["scoringDate"], self.infer(name, doc_id))
            except InferenceError as exc:
                self.candidate_failure(doc_id, name, exc)
                self.progress(name, doc_id)
                return
            if outcome.retry_fields:
                retries[doc_id] = outcome
            else:
                profiles[doc_id] = outcome.profile
                self.save_profile(doc_id, outcome.profile, unverified.cache_key)
                self.progress(name, doc_id)

        async with asyncio.TaskGroup() as pool:
            for doc_id, unverified in state["extracted"].items():
                pool.create_task(validate(doc_id, unverified))
        for doc_id, failure in self.failures.items():
            existing = self.store.get("candidate", doc_id)
            if existing["status"] != "validated":
                self.store.put("candidate", doc_id, dict(id=doc_id, documentId=doc_id, status="failed",
                               profile=None, error=failure["error"]))
        if not retries:
            self.done(name)
        return {"requirements": requirements, "profiles": profiles, "retries": retries}

    async def targeted_retry(self, state):
        name = "resume_extraction"
        output = state["extracted"].copy()
        self.begin(name)

        async def reextract(doc_id, outcome):
            self._emit("agent_retry", agent=name, candidate=doc_id)
            original = output[doc_id]
            try:
                profile = await extract(ExtractionInput(doc_id, original.source, outcome.retry_fields),
                                        self.infer(name, doc_id))
            except InferenceError as exc:
                self._emit("agent_failed", agent=name, candidate=doc_id, error=exc.as_dict())
            else:
                output[doc_id] = Unverified(original.cache_key, original.source, profile)

        async with asyncio.TaskGroup() as pool:
            for doc_id, outcome in state["retries"].items():
                pool.create_task(reextract(doc_id, outcome))
        previous_duration = self._agent(name)["durationMs"]
        self.started[name] -= (previous_duration or 0) / 1000
        self.done(name)
        return {"extracted": output}

    async def revalidate(self, state):
        name = "validation"
        profiles = state["profiles"].copy()

        async def validate(doc_id, initial):
            retry = state["extracted"][doc_id]
            outcome = initial
            try:
                verified = await validate_profile(retry.profile, retry.source.pages,
                                                  self.version["scoringDate"], self.infer(name, doc_id))
                original = initial.profile
                refreshed = verified.profile
                if all(len(getattr(refreshed, field)) >= len(getattr(original, field))
                       for field in ("skills", "employment", "education", "projects", "certifications")):
                    if len(verified.retry_fields) <= len(initial.retry_fields):
                        outcome = verified
            except InferenceError as exc:
                self._emit("agent_failed", agent=name, candidate=doc_id, error=exc.as_dict())
            profiles[doc_id] = outcome.profile
            self.save_profile(doc_id, outcome.profile, retry.cache_key)
            self.progress(name, doc_id)

        async with asyncio.TaskGroup() as pool:
            for doc_id, initial in state["retries"].items():
                pool.create_task(validate(doc_id, initial))
        self.done(name)
        return {"profiles": profiles}

    async def match(self, state):
        name = "skill_matching"
        self.begin(name)
        output = {}

        async with ContextBatcher(self.infer(name)) as batcher:
            async def candidate(doc_id, profile):
                result = await match(MatchingInput(profile, state["requirements"], self.version["scoringDate"]),
                                     self.embeddings, batcher.verify)
                output[doc_id] = result.matches
                if result.failure:
                    self.candidate_failure(doc_id, name, result.failure)
                self.progress(name, doc_id)

            async with asyncio.TaskGroup() as pool:
                for doc_id, profile in state["profiles"].items():
                    pool.create_task(candidate(doc_id, profile))
        self.done(name)
        return {"matches": output}

    async def ranking(self, state):
        name = "ranking"
        self.begin(name)
        try:
            rankings = rank(RankingInput(state["requirements"], ScoringWeights.model_validate(self.job["weights"]), state["matches"]))
        except InferenceError as exc:
            self.done(name, exc.as_dict())
            raise
        self._agent(name)["counts"]["processedCandidates"] = len(rankings)
        self.done(name)
        return {"rankings": rankings}

    async def reports(self, state):
        name = "report"
        self.begin(name)
        output = {}
        rankings = state["rankings"]

        async def batch(ranked):
            inputs = [ReportInput(state["profiles"][item.candidateId], item) for item in ranked]
            for item in await report_batch(self.version, inputs, self.infer(name)):
                output[item.candidateId] = item.model_dump()
                if item.narrativeFailure:
                    self._emit("agent_failed", agent=name, candidate=item.candidateId,
                               error=item.narrativeFailure.model_dump())
                self.progress(name, item.candidateId)

        async with asyncio.TaskGroup() as pool:
            for start in range(0, len(rankings), 6):
                pool.create_task(batch(rankings[start:start + 6]))
        self.done(name)
        return {"reports": output}

    def graph(self):
        graph = StateGraph(State)
        stages = {"extract": self.extraction, "jd": self.jd, "validate": self.validation,
                  "retry": self.targeted_retry, "revalidate": self.revalidate,
                  "match": self.match, "rank": self.ranking, "report": self.reports}
        for name, node in stages.items():
            graph.add_node(name, node)
        graph.add_edge(START, "extract")
        graph.add_edge(START, "jd")
        graph.add_edge(["extract", "jd"], "validate")
        graph.add_conditional_edges("validate", lambda state: bool(state["retries"]), {True: "retry", False: "match"})
        graph.add_edge("retry", "revalidate")
        graph.add_edge("revalidate", "match")
        graph.add_edge("match", "rank")
        graph.add_edge("rank", "report")
        graph.add_edge("report", END)
        return graph.compile()

    def finish(self, state):
        rankings = [item.model_dump() for item in state["rankings"]]
        requirements = state["requirements"].model_dump()
        previous = self.previous["rankings"] if self.previous else None
        changes = compare_rankings(previous["rankings"], rankings, previous["requirements"], requirements) if previous else []
        self.version.update(status="completed", finishedAt=utc_now())
        result = RankingsResponse(
            evaluation=self.version, requirements=requirements, weights=self.job["weights"],
            rankings=rankings, candidateFailures=[self.failures[doc] for doc in sorted(self.failures)],
            previousRankings=previous["rankings"] if previous else None,
            previousRequirements=previous["requirements"] if previous else None, changes=changes,
        ).model_dump()
        duration = round((time.monotonic() - self.clock) * 1000)
        self.metrics["durationMs"] = duration
        self._emit("evaluation_completed", duration=duration, results=dict(
            profiles={key: profile.model_dump() for key, profile in state["profiles"].items()},
            rankings=result, reports=state["reports"],
        ))

    def fail(self, error):
        duration = round((time.monotonic() - self.clock) * 1000)
        self.version.update(status="failed", finishedAt=utc_now(), error=error)
        for record in self.metrics["agents"]:
            if record["status"] == "running":
                self.done(record["agent"], error)
            elif record["status"] == "pending":
                record["status"] = "skipped"
        self.metrics["durationMs"] = duration
        self._emit("evaluation_failed", duration=duration, error=error)

    async def run(self):
        self.version["status"] = "running"
        self._emit("evaluation_started")
        try:
            state = await self.graph().ainvoke({}, config={"recursion_limit": 20})
            self.finish(state)
        except asyncio.CancelledError:
            self.fail(InferenceError("interrupted", "Evaluation was interrupted.", True).as_dict())
            raise
        except InferenceError as exc:
            self.fail(exc.as_dict())
        except Exception:
            self.fail(InferenceError("internal_error", "An unexpected screening error occurred.").as_dict())
            raise
