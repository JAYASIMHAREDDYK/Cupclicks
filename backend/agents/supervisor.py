"""Route verified screening work and check the final candidate partition."""

import asyncio
from dataclasses import dataclass

from backend.services.codex_provider import InferenceError


@dataclass(frozen=True)
class SupervisionInput:
    document_ids: tuple[str, ...]
    has_previous_version: bool


@dataclass(frozen=True)
class SupervisionPlan:
    document_ids: tuple[str, ...]
    reuse_previous_profiles: bool
    parsing_slots: asyncio.Semaphore


@dataclass(frozen=True)
class PublicationInput:
    planned: tuple[str, ...]
    ranked: tuple[str, ...]
    reported: tuple[str, ...]
    failures: tuple[str, ...]


class Supervisor:
    def prepare(self, item: SupervisionInput) -> SupervisionPlan:
        if not 1 <= len(item.document_ids) <= 20 or len(set(item.document_ids)) != len(item.document_ids):
            raise InferenceError("internal_error", "Evaluation contains invalid document IDs.")
        return SupervisionPlan(item.document_ids, item.has_previous_version, asyncio.Semaphore(2))

    @staticmethod
    def route(retry_ids) -> str:
        return "retry" if retry_ids else "ready"

    @staticmethod
    def publish(item: PublicationInput) -> None:
        planned, ranked, reported, failed = map(set, (item.planned, item.ranked, item.reported, item.failures))
        if (ranked != reported or len(item.ranked) != len(ranked)
                or not ranked | failed <= planned or planned - ranked - failed):
            raise InferenceError("internal_error", "Evaluation candidate and report records did not reconcile.")
