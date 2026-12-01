from app.rag.chunking import CHUNK_SIZE_CHARS, chunk_pages
from app.rag.extractor import ExtractedPage


def test_short_page_becomes_one_chunk_with_its_page_number():
    chunks = chunk_pages([ExtractedPage(page_number=3, text="  A short   page\nof text.  ")])
    assert [(c.content, c.page_number) for c in chunks] == [("A short page of text.", 3)]


def test_blank_page_produces_no_chunks():
    assert chunk_pages([ExtractedPage(page_number=1, text="  \n\t ")]) == []


def test_long_page_is_split_with_overlap_and_a_single_page_number():
    text = " ".join(f"word{i}" for i in range(400))
    chunks = chunk_pages([ExtractedPage(page_number=2, text=text)])

    assert len(chunks) > 1
    assert {c.page_number for c in chunks} == {2}
    for earlier, later in zip(chunks, chunks[1:]):
        assert earlier.content.split()[-1] in later.content.split()  # trailing words carried over
    assert all(len(c.content) < CHUNK_SIZE_CHARS * 2 for c in chunks)


def test_pages_are_never_merged_into_one_chunk():
    pages = [ExtractedPage(1, "first page text"), ExtractedPage(2, "second page text")]
    assert [(c.content, c.page_number) for c in chunk_pages(pages)] == [("first page text", 1), ("second page text", 2)]
