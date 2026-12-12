from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

Id = Annotated[str, StringConstraints(min_length=1, max_length=128, pattern=r"^[A-Za-z0-9_-]+$")]
Label = Annotated[str, StringConstraints(min_length=1, max_length=240)]
JobDescription = Annotated[str, StringConstraints(min_length=1, max_length=40000)]
Weight = Annotated[float, Field(ge=0, le=100, allow_inf_nan=False)]
Months = Annotated[int, Field(ge=0, le=1200)]
CATEGORIES = ("mandatorySkills", "relevantExperience", "preferredSkills", "relevantProjects", "education")
AGENTS = ("resume_extraction", "job_description", "validation", "skill_matching", "ranking", "report")


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class ErrorDetail(Record):
    field: str
    message: str


class Error(Record):
    code: str
    message: str
    details: list[ErrorDetail] = Field(default_factory=list)


class RuntimeFailure(Record):
    code: str
    message: str
    retryable: bool


class ScoringWeights(Record):
    mandatorySkills: Weight = 45
    relevantExperience: Weight = 25
    preferredSkills: Weight = 15
    relevantProjects: Weight = 10
    education: Weight = 5

    @model_validator(mode="after")
    def positive_total(self):
        if not any(self.model_dump().values()):
            raise ValueError("At least one scoring weight must be positive.")
        return self


class WeightOverrides(Record):
    mandatorySkills: Weight = None
    relevantExperience: Weight = None
    preferredSkills: Weight = None
    relevantProjects: Weight = None
    education: Weight = None

    @model_validator(mode="after")
    def nonempty(self):
        if not self.model_fields_set:
            raise ValueError("Supply at least one weight override.")
        return self


class RequirementOverrides(Record):
    mandatorySkills: list[Label] = Field(default_factory=list)
    preferredSkills: list[Label] = Field(default_factory=list)
    minimumRelevantMonths: Months | None = None
    education: list[Label] = Field(default_factory=list)
    responsibilities: list[Label] = Field(default_factory=list)
    projectExpectations: list[Label] = Field(default_factory=list)

    @model_validator(mode="after")
    def unique_terms(self):
        for field, value in self.model_dump(exclude_unset=True).items():
            if isinstance(value, list) and (len(set(value)) != len(value) or any(not term.strip() for term in value)):
                raise ValueError(f"{field} must contain unique non-blank terms.")
        return self


class CreateJob(Record):
    description: JobDescription
    overrides: RequirementOverrides = Field(default_factory=RequirementOverrides)
    weights: WeightOverrides = None

    @model_validator(mode="after")
    def nonblank(self):
        if not self.description.strip():
            raise ValueError("Job description cannot be blank.")
        return self


class CreateEvaluation(Record):
    jobId: Id
    documentIds: list[Id] = Field(min_length=1, max_length=20)

    @model_validator(mode="after")
    def unique_documents(self):
        if len(set(self.documentIds)) != len(self.documentIds):
            raise ValueError("Document IDs must be unique.")
        return self


class Rerank(Record):
    baseVersion: Annotated[int, Field(ge=1)]
    description: JobDescription = None
    overrides: RequirementOverrides = None
    weights: WeightOverrides = None

    @model_validator(mode="after")
    def has_change(self):
        if self.model_fields_set == {"baseVersion"}:
            raise ValueError("Supply a job description, requirements or weights update.")
        if self.description is not None and not self.description.strip():
            raise ValueError("Job description cannot be blank.")
        return self


class Evidence(Record):
    id: Id
    source: Literal["resume", "job_description"]
    page: Annotated[int, Field(ge=1)] | None
    quote: Annotated[str, StringConstraints(min_length=1, max_length=2000)]


class MissingInformation(Record):
    field: str
    reason: Literal["not_stated", "incomplete", "contradictory"]
    detail: str


class ValidationIssue(Record):
    field: str
    reason: Literal["unsupported_claim", "invalid_evidence", "contradictory_dates", "invalid_duration"]
    detail: str
    evidenceIds: list[Id]


class Skill(Record):
    name: Label
    evidenceIds: list[Id]


class Employment(Record):
    id: Id
    employer: Label | None
    role: Label | None
    startDate: str | None
    endDate: str | None
    ongoing: bool | None
    durationMonths: Months | None
    description: str | None
    skills: list[Label]
    evidenceIds: list[Id]


class Education(Record):
    qualification: Label | None
    fieldOfStudy: Label | None
    institution: Label | None
    evidenceIds: list[Id]


class Project(Record):
    id: Id
    name: Label | None
    description: str | None
    skills: list[Label]
    evidenceIds: list[Id]


class Certification(Record):
    name: Label
    issuer: Label | None
    evidenceIds: list[Id]


class CandidateProfile(Record):
    candidateId: Id
    name: Label | None
    skills: list[Skill]
    employment: list[Employment]
    education: list[Education]
    projects: list[Project]
    certifications: list[Certification]
    evidence: list[Evidence]
    missingInformation: list[MissingInformation]
    validationIssues: list[ValidationIssue]


class Requirement(Record):
    id: Id
    text: Label
    source: Literal["job_description", "reviewer_override"]
    evidenceIds: list[Id]


class ExperienceRequirement(Record):
    minimumMonths: Months
    requirement: Requirement


class JobRequirements(Record):
    mandatorySkills: list[Requirement]
    preferredSkills: list[Requirement]
    relevantExperience: ExperienceRequirement | None
    education: list[Requirement]
    responsibilities: list[Requirement]
    projectExpectations: list[Requirement]
    evidence: list[Evidence]


class SkillMatch(Record):
    requirementId: Id
    requiredSkill: Label
    priority: Literal["mandatory", "preferred"]
    matchType: Literal["exact", "alias", "contextual", "transferable", "not_evidenced"]
    candidateSkill: Label | None
    evidenceIds: list[Id]


class ExperienceAssessment(Record):
    employmentId: Id
    relevance: Literal["relevant", "irrelevant", "undetermined"]
    creditedMonths: Months | None
    requirementIds: list[Id]
    evidenceIds: list[Id]


class RequirementAssessment(Record):
    requirementId: Id
    status: Literal["verified", "not_evidenced"]
    evidenceIds: list[Id]


class CandidateMatches(Record):
    skills: list[SkillMatch]
    employment: list[ExperienceAssessment]
    relevantExperienceMonths: Months | None
    projects: list[RequirementAssessment]
    education: list[RequirementAssessment]


class Contribution(Record):
    applicable: bool
    rawFraction: Annotated[float, Field(ge=0, le=1)] | None
    effectiveWeight: Weight
    points: Weight


class ScoreBreakdown(Record):
    mandatorySkills: Contribution
    relevantExperience: Contribution
    preferredSkills: Contribution
    relevantProjects: Contribution
    education: Contribution


class Ranking(Record):
    model_config = ConfigDict(frozen=True)
    candidateId: Id
    rank: Annotated[int, Field(ge=1, le=20)]
    score: Weight
    matches: CandidateMatches
    breakdown: ScoreBreakdown


class ReportStrength(Record):
    summary: str
    evidenceIds: list[Id]


class ReviewRecommendation(Record):
    summary: str
    requirementIds: list[Id]
    evidenceIds: list[Id]


class Report(Record):
    evaluationId: Id
    version: int
    candidateId: Id
    ranking: Ranking
    missingInformation: list[MissingInformation]
    validationIssues: list[ValidationIssue]
    evidence: list[Evidence]
    strengths: list[ReportStrength]
    recommendations: list[ReviewRecommendation]
    narrativeSource: Literal["codex", "deterministic_fallback"]
    narrativeFailure: RuntimeFailure | None
    generatedAt: str
