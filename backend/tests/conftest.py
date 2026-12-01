from types import SimpleNamespace

import pytest

TEXTS = [
    "A binary heap stores elements in an array so the smallest element is always at the root. "
    "Insertion into a balanced search tree takes logarithmic time because each comparison halves the remaining nodes.",
    "Hash tables compute an index from the key which gives constant average lookup cost. "
    "Collisions are resolved by chaining entries together or by probing for another free bucket.",
    "A stack removes the most recently added element first while a queue removes the oldest element first. "
    "Both structures support insertion and removal in constant time when implemented with linked nodes.",
]


@pytest.fixture
def chunks():
    """Stand-ins for DocumentChunk rows; only the attributes the agents read."""
    return [
        SimpleNamespace(
            id=index + 1,
            document_id=10,
            page_number=index + 1,
            content=text,
            document=SimpleNamespace(filename="notes.pdf", week_id=3),
        )
        for index, text in enumerate(TEXTS)
    ]
