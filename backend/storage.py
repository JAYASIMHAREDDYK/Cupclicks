from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

from sqlalchemy import (
    JSON, Column, Integer, LargeBinary, MetaData, String, Table,
    create_engine, event, insert, select, update,
)
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

from backend.schemas import AGENTS, EvaluationVersion, ScoringWeights, WorkflowEvent

metadata = MetaData()
documents = Table("documents", metadata,
    Column("id", String, primary_key=True), Column("digest", String, nullable=False),
    Column("data", LargeBinary, nullable=False), Column("metadata", JSON, nullable=False))
records = Table("records", metadata, Column("kind", String, primary_key=True),
    Column("key", String, primary_key=True), Column("value", JSON, nullable=False))
versions = Table("versions", metadata, Column("id", String, primary_key=True),
    Column("number", Integer, primary_key=True), Column("state", JSON, nullable=False))
events = Table("events", metadata, Column("id", String, primary_key=True),
    Column("version", Integer, primary_key=True), Column("sequence", Integer, primary_key=True),
    Column("data", JSON, nullable=False))


def utc_now():
    return datetime.now(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def identifier(prefix):
    return f"{prefix}_{uuid4().hex}"


def empty_counts(total=0):
    return dict(processedCandidates=0, totalCandidates=total, inferenceCalls=0,
                inferenceCacheHits=0, profileCacheHits=0, inferenceLatencyMs=0)


class StoreError(Exception):
    def __init__(self, status, code, message):
        super().__init__(message)
        self.status, self.code = status, code


class Store:
    def __init__(self, file: Path):
        file.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        file.touch(mode=0o600, exist_ok=True)
        self.engine = create_engine(f"sqlite:///{file.resolve()}", connect_args={"timeout": 15})

        @event.listens_for(self.engine, "connect")
        def initialize(connection, _):
            connection.execute("PRAGMA journal_mode=WAL")

        metadata.create_all(self.engine)

    @contextmanager
    def write_transaction(self):
        with self.engine.begin() as conn:
            conn.exec_driver_sql("BEGIN IMMEDIATE")
            yield conn

    @staticmethod
    def _get(conn, kind, key):
        return conn.scalar(select(records.c.value).where(records.c.kind == kind, records.c.key == key))

    @staticmethod
    def _put(conn, kind, key, value):
        stmt = sqlite_insert(records).values(kind=kind, key=key, value=value)
        conn.execute(stmt.on_conflict_do_update(index_elements=["kind", "key"], set_={"value": value}))

    def get(self, kind, key):
        with self.engine.connect() as conn:
            return self._get(conn, kind, key)

    def put(self, kind, key, value):
        with self.engine.begin() as conn:
            self._put(conn, kind, key, value)

    def read_inference(self, key):
        return self.get("inference", key)

    def write_inference(self, key, data):
        self.put("inference", key, data)

    def add_documents(self, uploads):
        results = []
        with self.engine.begin() as conn:
            for filename, digest, data in uploads:
                doc_id = identifier("doc")
                result = dict(id=doc_id, filename=filename, createdAt=utc_now())
                conn.execute(insert(documents).values(id=doc_id, digest=digest, data=data, metadata=result))
                self._put(conn, "candidate", doc_id, dict(
                    id=doc_id, documentId=doc_id, status="pending", profile=None, error=None))
                results.append(result)
        return results

    def document(self, document_id):
        with self.engine.connect() as conn:
            return conn.execute(select(documents).where(documents.c.id == document_id)).mappings().one()

    @staticmethod
    def _job(description, overrides, weights):
        return dict(id=identifier("job"), description=description, overrides=overrides,
                    weights=weights, createdAt=utc_now())

    def create_job(self, description, overrides, weights):
        job = self._job(description, overrides, weights)
        self.put("job", job["id"], job)
        return job

    @staticmethod
    def _version(evaluation_id, job, number, previous, document_ids):
        created = utc_now()
        return EvaluationVersion(
            evaluationId=evaluation_id, jobId=job["id"], version=number,
            previousVersion=previous["version"] if previous else None, status="queued",
            documentIds=document_ids, scoringDate=previous["scoringDate"] if previous else created[:10],
            createdAt=created, finishedAt=None, error=None,
        ).model_dump()

    def create_version(self, job_id, document_ids):
        with self.write_transaction() as conn:
            job = self._get(conn, "job", job_id)
            found = conn.scalars(select(documents.c.id).where(documents.c.id.in_(document_ids))).all()
            if job is None or len(found) != len(document_ids):
                raise StoreError(404, "not_found", "Job or document ID not found.")
            result = self._version(identifier("eval"), job, 1, None, document_ids)
            conn.execute(insert(versions).values(id=result["evaluationId"], number=1, state=result))
        return result

    def rerank(self, evaluation_id, changes):
        with self.write_transaction() as conn:
            existing = conn.scalars(select(versions.c.state).where(
                versions.c.id == evaluation_id).order_by(versions.c.number.desc())).all()
            if not existing:
                raise StoreError(404, "not_found", "Evaluation not found.")
            if existing[0]["status"] in ("queued", "running"):
                raise StoreError(409, "conflict", "An evaluation version is still active.")
            base = next((item for item in existing if item["status"] == "completed"), None)
            if base is None or base["version"] != changes["baseVersion"]:
                raise StoreError(409, "conflict", "Use the latest completed version as the rerank base.")
            previous_job = self._get(conn, "job", base["jobId"])
            try:
                weights = ScoringWeights.model_validate(
                    previous_job["weights"] | changes.get("weights", {})).model_dump()
            except ValueError as exc:
                raise StoreError(422, "invalid_request", "At least one weight must be positive.") from exc
            job = self._job(changes.get("description", previous_job["description"]),
                            changes.get("overrides", previous_job["overrides"]), weights)
            self._put(conn, "job", job["id"], job)
            result = self._version(evaluation_id, job, existing[0]["version"] + 1, base, base["documentIds"])
            conn.execute(insert(versions).values(id=evaluation_id, number=result["version"], state=result))
        return result

    def version(self, evaluation_id, number=None):
        query = select(versions.c.state).where(versions.c.id == evaluation_id)
        if number is not None:
            query = query.where(versions.c.number == number)
        with self.engine.connect() as conn:
            result = conn.scalar(query.order_by(versions.c.number.desc()).limit(1))
        if result is None:
            raise StoreError(404, "not_found", "Evaluation version not found.")
        return result

    @staticmethod
    def key(version):
        return f'{version["evaluationId"]}:{version["version"]}'

    def event(self, version, kind, *, agent=None, candidate=None, duration=None,
              counts=None, error=None, metrics=None, results=None):
        evaluation_id, number = version["evaluationId"], version["version"]
        with self.write_transaction() as conn:
            selector = (events.c.id == evaluation_id, events.c.version == number)
            latest = conn.scalar(select(events.c.sequence).where(*selector).order_by(events.c.sequence.desc()).limit(1))
            sequence = (latest or 0) + 1
            item = WorkflowEvent(
                sequence=sequence, evaluationId=evaluation_id, version=number, at=utc_now(),
                type=kind, agent=agent, candidateId=candidate, durationMs=duration,
                counts=counts or empty_counts(), error=error,
            ).model_dump()
            conn.execute(insert(events).values(id=evaluation_id, version=number, sequence=sequence, data=item))
            conn.execute(update(versions).where(versions.c.id == evaluation_id,
                         versions.c.number == number).values(state=version))
            if metrics is not None:
                self._put(conn, "metrics", self.key(version), metrics)
            if results is not None:
                self._put(conn, "results", self.key(version), results)
        return item

    def list_events(self, version, after):
        with self.engine.connect() as conn:
            return conn.scalars(select(events.c.data).where(events.c.id == version["evaluationId"],
                events.c.version == version["version"], events.c.sequence > after).order_by(events.c.sequence)).all()

    def recover_interrupted(self):
        with self.engine.connect() as conn:
            versions_at_start = conn.scalars(select(versions.c.state)).all()
        for version in versions_at_start:
            if version["status"] in ("queued", "running"):
                error = dict(code="interrupted", message="Evaluation interrupted by a server restart.", retryable=True)
                metrics = self.get("metrics", self.key(version)) or default_metrics(version)
                for agent in metrics["agents"]:
                    if agent["status"] in ("running", "pending"):
                        agent["status"] = "failed" if agent["status"] == "running" else "skipped"
                version.update(status="failed", error=error, finishedAt=utc_now())
                metrics["evaluation"] = version
                self.event(version, "evaluation_failed", counts=metrics["counts"], error=error, metrics=metrics)


def default_metrics(version):
    total = len(version["documentIds"])
    return dict(evaluation=version, durationMs=None, counts=empty_counts(total), labelledAccuracy=None,
                agents=[dict(agent=name, status="pending", durationMs=None, counts=empty_counts(total)) for name in AGENTS])
