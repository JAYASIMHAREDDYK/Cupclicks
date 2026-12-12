"""Canonical skill identity and evidence-aware alias normalization."""

from dataclasses import dataclass
import re

from backend.agents.validation import contains, normalize
from backend.schemas import CandidateProfile, JobRequirements, Skill


ALIASES = {
    "python": {"python3", "python 3", "py3"},
    "javascript": {"js", "ecmascript"},
    "typescript": {"ts"},
    "react": {"react.js", "reactjs", "react js"},
    "react native": {"reactnative"},
    "node.js": {"nodejs", "node js", "node"},
    "postgresql": {"postgres", "postgre sql", "pgsql"},
    "kubernetes": {"k8s"},
    "amazon web services": {"aws"},
    "microsoft azure": {"azure"},
    "google cloud platform": {"gcp", "google cloud"},
    "continuous integration and delivery": {"ci/cd", "ci-cd"},
    "structured query language": {"sql"},
    "scikit-learn": {"sklearn", "scikit learn"},
    "scikit-image": {"skimage"},
    "fastapi": {"fast api"},
    "rest api": {"rest", "restful api", "restful apis", "rest apis", "restful http/json apis", "restful services"},
    "sentence transformers": {"sentencetransformers", "sentence-transformers", "all-minilm-l6-v2"},
    "machine learning": {"ml"},
    "natural language processing": {"nlp"},
}
DISPLAY_SKILLS = {
    "python": "Python", "fastapi": "FastAPI", "postgresql": "PostgreSQL",
    "rest api": "REST APIs", "docker": "Docker", "redis": "Redis", "kubernetes": "Kubernetes",
    "continuous integration and delivery": "CI/CD", "sentence transformers": "Sentence Transformers",
    "langgraph": "LangGraph", "langchain": "LangChain", "react": "React", "react native": "React Native",
    "java": "Java", "javascript": "JavaScript", "typescript": "TypeScript",
}
INDEX = {normalize(alias): key for key, names in ALIASES.items() for alias in names | {key}}
INDEX.update({key: key for key in DISPLAY_SKILLS})
SKILL_SUFFIXES = re.compile(
    r"(?:data model(?:ing|ling)(?: and quer(?:y|ying))?|data models(?: and queries)?|"
    r"(?:api )?development|caching|deployments?|pipelines?|framework|"
    r"engine|containers?|containerization|asgi|\(asgi\))", re.I,
)
CONFLICTS = {frozenset(pair) for pair in [
    ("java", "javascript"), ("react", "react native"), ("amazon web services", "microsoft azure"),
    ("structured query language", "nosql"),
]}


def canonical(skill):
    value = normalize(skill)
    if value in INDEX:
        return INDEX[value]
    for term in sorted(INDEX, key=len, reverse=True):
        if value.startswith(term + " ") and SKILL_SUFFIXES.fullmatch(value[len(term):].strip()):
            return INDEX[term]
    return value


def alternatives(skill):
    return tuple(term.strip() for term in re.split(r"\s+or\s+", skill, flags=re.I) if term.strip())


def normalize_job_skill(skill):
    # Keep unknown capabilities as stated. Normalize a tool when it is explicit.
    values = alternatives(skill)
    normalized = []
    for value in values:
        key = canonical(value)
        if key not in DISPLAY_SKILLS and len(values) > 1:
            named = {INDEX[term] for term in INDEX if contains(term, value)}
            if len(named) == 1:
                key = named.pop()
        normalized.append(DISPLAY_SKILLS.get(key, value))
    return " or ".join(dict.fromkeys(normalized))


def skill_equivalent(required, claimed):
    return canonical(claimed) in {canonical(term) for term in alternatives(required)}


def aliases(skill):
    key = canonical(skill)
    return {key} | ALIASES.get(key, set())


def mentions(skill, quote):
    choices = alternatives(skill)
    if len(choices) > 1:
        return any(mentions(choice, quote) for choice in choices)
    query = canonical(skill)
    text = normalize(quote)
    if query == "react":
        text = re.sub(r"\breact[ .-]+native\b", "", text)
    if query == "structured query language":
        text = re.sub(r"\bno[ .-]+sql\b", "", text)
    for term in aliases(skill):
        escaped = re.escape(term)
        positive = re.sub(
            rf"\b(?:no|without|lacks?)\s+(?:(?:any|prior|practical|hands-on)\s+)?"
            rf"(?:experience|knowledge|exposure|proficiency)(?:\s+(?:with|in|of|to))?\s+{escaped}(?![\w+#])"
            rf"|(?<![\w+#]){escaped}\s+(?:was\s+)?not\s+(?:used|known)(?!\w)",
            "", text,
        )
        if contains(term, positive):
            return True
    return False



@dataclass(frozen=True)
class NormalisationInput:
    profiles: dict[str, CandidateProfile]
    requirements: JobRequirements


@dataclass(frozen=True)
class NormalisationResult:
    skills: dict[str, list[Skill]]
    requirements: JobRequirements


def normalise_skills(item: NormalisationInput) -> NormalisationResult:
    # Preserve source labels for reports. Merge only evidence for equivalent labels.
    profiles = {}
    for candidate, profile in item.profiles.items():
        groups = {}
        for skill in profile.skills:
            key = canonical(skill.name)
            old = groups.get(key)
            groups[key] = skill if old is None else old.model_copy(
                update={"evidenceIds": list(dict.fromkeys(old.evidenceIds + skill.evidenceIds))}
            )
        profiles[candidate] = list(groups.values())
    mandatory = {canonical(term.text) for term in item.requirements.mandatorySkills}
    def unique(requirements, exclude):
        seen = set(exclude)
        output = []
        for requirement in requirements:
            key = canonical(requirement.text)
            if key not in seen:
                seen.add(key)
                output.append(requirement)
        return output
    requirements = item.requirements.model_copy(update={
        "mandatorySkills": unique(item.requirements.mandatorySkills, set()),
        "preferredSkills": unique(item.requirements.preferredSkills, mandatory),
    })
    return NormalisationResult(profiles, requirements)
