"""Generate a printable copy of the verified report snapshot."""

from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer


LABELS = {
    "mandatorySkills": "Mandatory skills", "relevantExperience": "Relevant experience",
    "preferredSkills": "Preferred skills", "relevantProjects": "Relevant projects",
    "education": "Education and qualifications",
}


def export_pdf(reports):
    buffer = BytesIO()
    styles = getSampleStyleSheet()
    doc = SimpleDocTemplate(buffer, title="HireGraph AI evaluation reports", leftMargin=48, rightMargin=48)
    parts = []

    def paragraph(value, style="BodyText"):
        parts.append(Paragraph(escape(str(value)), styles[style]))

    if not reports:
        paragraph("HireGraph AI evaluation reports", "Title")
        paragraph("No candidate reports are available for this evaluation.")
    for index, report in enumerate(reports):
        if index:
            parts.append(PageBreak())
        rank, score = report["ranking"]["rank"], report["ranking"]["score"]
        paragraph("HireGraph AI candidate report", "Title")
        paragraph(f'{report["candidateId"]} | Evaluation version {report["version"]}')
        paragraph(f"Rank {rank} | Score {score:.2f} / 100")
        source = "Deterministic fallback" if report["narrativeSource"] == "deterministic_fallback" else "Codex evidence selection"
        paragraph(f"Report source: {source}")
        paragraph("Score breakdown", "Heading2")
        for key, contribution in report["ranking"]["breakdown"].items():
            paragraph(f'{LABELS[key]}: {contribution["points"]:.2f} points ({contribution["effectiveWeight"]:.2f}% weight)')
        matches = report["ranking"]["matches"]
        paragraph("Skills and experience", "Heading2")
        for skill in matches["skills"]:
            label = skill["matchType"].replace("_", " ")
            refs = ", ".join(skill["evidenceIds"])
            suffix = f" [{refs}]" if refs else ""
            source_skill = (f' ({skill["candidateSkill"]})'
                            if skill["candidateSkill"] and skill["candidateSkill"] != skill["requiredSkill"] else "")
            paragraph(f'{skill["requiredSkill"]}: {label}{source_skill}{suffix}')
        months = matches["relevantExperienceMonths"]
        paragraph("Verified relevant experience: " + (f"{months} months" if months is not None else "undetermined"))
        for role in matches["employment"]:
            paragraph(f'Employment {role["employmentId"]}: {role["relevance"]} [{", ".join(role["evidenceIds"])}]')
        for title, key in (
            ("Strengths", "strengths"), ("Missing information", "missingInformation"),
            ("Validation issues", "validationIssues"), ("Human review recommendations", "recommendations"),
        ):
            if report[key]:
                paragraph(title, "Heading2")
                for row in report[key]:
                    summary = row["summary"] if "summary" in row else f'{row["field"]}: {row["detail"]}'
                    refs = ", ".join(row.get("evidenceIds", []))
                    paragraph(f"{summary} [{refs}]" if refs else summary)
        if report["evidence"]:
            paragraph("Evidence", "Heading2")
            for item in report["evidence"]:
                page = f' (p. {item["page"]})' if item["page"] is not None else ""
                paragraph(f'{item["id"]}{page}: {item["quote"]}')
        parts.append(Spacer(1, 10))
        paragraph("Review the underlying evidence before making a decision.")
    doc.build(parts)
    return buffer.getvalue()
