import re
from dataclasses import dataclass

from pypdf import PdfReader

from app.config import settings
from app.ocr.processor import page_needs_ocr

UNSTORABLE = re.compile("[\x00\ud800-\udfff]")  # a PDF can yield these, and PostgreSQL will not store them


class PdfProblem(ValueError):
    """This PDF cannot be taken; the message says why, in words fit to show the person who uploaded it."""


@dataclass
class ExtractedPage:
    page_number: int  # 1-indexed
    text: str


def extract_pdf_pages(file_path: str) -> tuple[list[ExtractedPage], int]:
    """Returns extracted pages (text-based ones only) and a count of pages skipped as scanned/image-only."""
    reader = PdfReader(file_path)
    if reader.is_encrypted and not reader.decrypt(""):  # many PDFs are locked with an empty password
        raise PdfProblem("This PDF is protected with a password. Remove the password and upload it again.")
    if len(reader.pages) > settings.max_pdf_pages:
        raise PdfProblem(f"This PDF has more than {settings.max_pdf_pages} pages. Split it and upload the parts.")

    pages: list[ExtractedPage] = []
    skipped = 0
    characters = 0

    for index, page in enumerate(reader.pages, start=1):
        text = UNSTORABLE.sub("", page.extract_text() or "").strip()
        characters += len(text)
        if characters > settings.max_pdf_characters:
            raise PdfProblem("This PDF has too much text to take in one go. Split it and upload the parts.")
        if page_needs_ocr(text):
            skipped += 1
            continue
        pages.append(ExtractedPage(page_number=index, text=text))

    return pages, skipped
