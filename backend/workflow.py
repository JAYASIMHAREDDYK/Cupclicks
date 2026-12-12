"""A persisted screening run driven by twelve LangGraph agents."""

import asyncio
from dataclasses import dataclass
from pathlib import PurePath
import time
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from backend.agents.extraction import ExtractionInput, extract
from backend.agents.job import analyze_job, apply_overrides
from backend.agents.experience import ExperienceInput, ExperienceResult, analyze_experience
from backend.agents.matching import ContextBatcher, MatchingInput, match_skills
from backend.agents.missing_information import MissingInformationInput, detect_missing
from backend.agents.normalisation import NormalisationInput, normalise_skills
from backend.agents.parsing import ParsingInput, parse_document
from backend.agents.report_verification import ReportVerificationInput, verify_report
from backend.agents.supervisor import PublicationInput, SupervisionInput, SupervisionPlan, Supervisor
from backend.agents.ranking import RankingInput, compare_rankings, rank
from backend.agents.report import ReportInput, report_batch
from backend.agents.validation import ValidationResult, validate_job, verify_profile
from backend.schemas import CandidateMatches, CandidateProfile, JobRequirements, Ranking, RankingsResponse, ScoringWeights
from backend.services.codex_provider import InferenceError
from backend.services.documents import ResumeText, redact
from backend.storage import default_metrics, utc_now

PROFILE_VERSION = "resume-validation-v3"


@dataclass(frozen=True)
class Unverified:
    cache_key: str
    source: ResumeText
    profile: CandidateProfile


class State(TypedDict, total=False):
    plan: SupervisionPlan
    sources: dict[str, tuple[str, ResumeText]]
    extracted: dict[str, Unverified]
    cached: dict[str, CandidateProfile]
    raw_requirements: JobRequirements
    requirements: JobRequirements
    retries: dict[str, ValidationResult]
    profiles: dict[str, CandidateProfile]
    matching_profiles: dict[str, CandidateProfile]
    skill_matches: dict[str, CandidateMatches]
    experience: dict[str, ExperienceResult]
    matches: dict[str, CandidateMatches]
    screened_profiles: dict[str, CandidateProfile]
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
        self.supervisor = Supervisor()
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
        self.failures.setdefault(candidate, dict(candidateId=candidate, documentId=candidate, agent=agent, error=error))
        self._emit("agent_failed", agent=agent, candidate=candidate, error=error)

    async def supervise(self, state):
        self.begin("supervisor")
        plan = self.supervisor.prepare(SupervisionInput(tuple(self.version["documentIds"]), self.previous is not None))
        return {"plan": plan}

    async def parsing(self, state):
        name = "document_parsing"
        self.begin(name)
        plan = state["plan"]
        sources, cached = {}, {}
        if plan.reuse_previous_profiles:
            for doc_id in plan.document_ids:
                profile = self.previous["profiles"].get(doc_id)
                if profile:
                    cached[doc_id] = CandidateProfile.model_validate(profile)
                    self.profile_cache_hit(name, doc_id)
                else:
                    old = next(row for row in self.previous["rankings"]["candidateFailures"] if row["candidateId"] == doc_id)
                    self.candidate_failure(doc_id, old["agent"], InferenceError(**old["error"]))
                self.progress(name, doc_id)
        else:
            async def parse(doc_id):
                doc = self.store.document(doc_id)
                extension = PurePath(doc["metadata"]["filename"]).suffix.casefold()
                key = f'{PROFILE_VERSION}:{getattr(self.provider, "model", None)}:{extension}:{doc["digest"]}'
                if existing := self.store.get("profile", key):
                    cached[doc_id] = CandidateProfile.model_validate(existing | {"candidateId": doc_id})
                    self.profile_cache_hit(name, doc_id)
                else:
                    try:
                        async with plan.parsing_slots:
                            source = await asyncio.to_thread(parse_document, ParsingInput(doc["metadata"]["filename"], doc["data"]))
                        sources[doc_id] = (key, source)
                    except InferenceError as exc:
                        self.candidate_failure(doc_id, name, exc)
                self.progress(name, doc_id)
            async with asyncio.TaskGroup() as pool:
                for doc_id in plan.document_ids:
                    pool.create_task(parse(doc_id))
        self.done(name)
        return {"sources": sources, "cached": cached}

    async def extraction(self, state):
        name = "resume_extraction"
        self.begin(name)
        extracted = {}
        async def analyze(doc_id, key, source):
            try:
                profile = await extract(ExtractionInput(doc_id, source), self.infer(name, doc_id))
                extracted[doc_id] = Unverified(key, source, profile)
            except InferenceError as exc:
                self.candidate_failure(doc_id, name, exc)
            self.progress(name, doc_id)
        async with asyncio.TaskGroup() as pool:
            for doc_id, (key, source) in state["sources"].items():
                pool.create_task(analyze(doc_id, key, source))
        self.done(name)
        return {"extracted": extracted}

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
                outcome = await verify_profile(unverified.profile, unverified.source.pages,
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
                verified = await verify_profile(retry.profile, retry.source.pages,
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

    async def normalise(self, state):
        name = "skill_normalisation"
        self.begin(name)
        output = normalise_skills(NormalisationInput(state["profiles"], state["requirements"]))
        profiles = {key: profile.model_copy(update={"skills": output.skills[key]})
                    for key, profile in state["profiles"].items()}
        self._agent(name)["counts"]["processedCandidates"] = len(profiles)
        self.done(name)
        return {"matching_profiles": profiles, "requirements": output.requirements}

    async def assess(self, state, name, fn, result_field, profile_field):
        self.begin(name)
        output = {}
        async with ContextBatcher(self.infer(name)) as batcher:
            async def candidate(doc_id, profile):
                result = await fn(profile, batcher.verify)
                output[doc_id] = result
                if result.failure:
                    self.candidate_failure(doc_id, name, result.failure)
                self.progress(name, doc_id)
            async with asyncio.TaskGroup() as pool:
                for doc_id, profile in state[profile_field].items():
                    pool.create_task(candidate(doc_id, profile))
        self.done(name)
        return {result_field: output}

    async def match(self, state):
        async def evaluate(profile, infer):
            return await match_skills(MatchingInput(profile, state["requirements"], self.version["scoringDate"]),
                                      self.embeddings, infer)
        output = await self.assess(state, "skill_matching", evaluate, "skill_matches", "matching_profiles")
        return {"skill_matches": {doc: result.matches for doc, result in output["skill_matches"].items()}}

    async def experience(self, state):
        async def evaluate(profile, infer):
            return await analyze_experience(ExperienceInput(profile, state["requirements"],
                                            self.version["scoringDate"]), infer)
        return await self.assess(state, "experience_analysis", evaluate, "experience", "profiles")

    async def missing(self, state):
        name = "missing_information"
        self.begin(name)
        profiles, matches = {}, {}
        for doc_id in state["plan"].document_ids:
            profile = state["profiles"].get(doc_id)
            if profile is None:
                # Failed extraction has its own persisted failure record, never a list of absent claims.
                detect_missing(MissingInformationInput(None))
                self.progress(name, doc_id)
                continue
            roles = state["experience"][doc_id]
            match = state["skill_matches"][doc_id].model_copy(update={
                "employment": roles.employment, "relevantExperienceMonths": roles.months,
            })
            findings = detect_missing(MissingInformationInput(profile, state["requirements"], match))
            profiles[doc_id] = profile.model_copy(update={"missingInformation": findings.findings})
            self.save_profile(doc_id, profiles[doc_id])
            matches[doc_id] = match
            self.progress(name, doc_id)
        self.done(name)
        return {"screened_profiles": profiles, "matches": matches}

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
            inputs = [ReportInput(state["screened_profiles"][item.candidateId], item) for item in ranked]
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

    async def verify_reports(self, state):
        name = "report_verification"
        self.begin(name)
        reports = {}
        for ranking in state["rankings"]:
            doc_id = ranking.candidateId
            result = verify_report(ReportVerificationInput(
                self.version["evaluationId"], self.version["version"],
                ReportInput(state["screened_profiles"][doc_id], ranking), state["reports"].get(doc_id),
            ))
            reports[doc_id] = result.report.model_dump()
            if result.corrected:
                self._emit("agent_failed", agent=name, candidate=doc_id,
                           error=result.report.narrativeFailure.model_dump())
            self.progress(name, doc_id)
        self.done(name)
        return {"reports": reports}

    async def approve(self, state):
        name = "supervisor"
        self.supervisor.publish(PublicationInput(
            state["plan"].document_ids, tuple(row.candidateId for row in state["rankings"]),
            tuple(state["reports"]), tuple(self.failures),
        ))
        self._agent(name)["counts"]["processedCandidates"] = len(state["plan"].document_ids)
        self.done(name)
        return {}

    def graph(self):
        graph = StateGraph(State)
        stages = {"supervise": self.supervise, "parse": self.parsing, "extract": self.extraction,
                  "jd": self.jd, "verify": self.validation, "retry": self.targeted_retry,
                  "reverify": self.revalidate, "normalise": self.normalise, "experience": self.experience,
                  "match": self.match, "missing": self.missing, "rank": self.ranking, "report": self.reports,
                  "verify_reports": self.verify_reports, "approve": self.approve}
        for name, node in stages.items():
            graph.add_node(name, node)
        graph.add_edge(START, "supervise")
        graph.add_edge("supervise", "parse")
        graph.add_edge("supervise", "jd")
        graph.add_edge("parse", "extract")
        graph.add_edge(["extract", "jd"], "verify")
        graph.add_conditional_edges("verify", lambda state: self.supervisor.route(state["retries"]),
                                    {"retry": "retry", "ready": "normalise"})
        graph.add_edge("retry", "reverify")
        graph.add_edge("reverify", "normalise")
        graph.add_edge("normalise", "match")
        graph.add_edge("normalise", "experience")
        graph.add_edge(["match", "experience"], "missing")
        graph.add_edge("missing", "rank")
        graph.add_edge("rank", "report")
        graph.add_edge("report", "verify_reports")
        graph.add_edge("verify_reports", "approve")
        graph.add_edge("approve", END)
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
