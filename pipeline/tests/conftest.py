"""Shared fixtures: a tiny synthetic embedding model and a small corpus built from the real RBI fixtures."""

import json
from pathlib import Path

import numpy as np
import pytest

from regcopilot.embed import quantize_rows
from regcopilot.ingest import save
from regcopilot.models import Block, Document
from regcopilot.sources import rbi

FIX = Path(__file__).parent / "fixtures"

WORDS = [
    "bank",
    "banks",
    "know",
    "your",
    "customer",
    "kyc",
    "certified",
    "copy",
    "notary",
    "public",
    "abroad",
    "foreign",
    "portfolio",
    "investors",
    "fpi",
    "securitisation",
    "notes",
    "ticket",
    "size",
    "crore",
    "minimum",
    "directions",
    "reserve",
    "india",
    "amendment",
    "money",
    "laundering",
    "aadhaar",
    "beneficial",
    "owner",
    "partnership",
    "firm",
    "capital",
    "profits",
    "business",
    "continuity",
    "disaster",
    "recovery",
    "market",
    "infrastructure",
    "institutions",
    "mutual",
    "fund",
    "stock",
    "broker",
    "margin",
    "trading",
    "settlement",
    "guarantee",
    "fund",
    "commodity",
    "derivatives",
    "the",
    "of",
    "and",
    "a",
    "to",
    "in",
    "for",
    "is",
    "be",
    "shall",
    "by",
    "on",
    "with",
    "as",
    "or",
    "at",
    "from",
    "which",
    "any",
    "this",
    "that",
    "are",
]


def make_tiny_model(d: Path) -> Path:
    d.mkdir(parents=True, exist_ok=True)
    vocab = ["[PAD]", "[UNK]", "[CLS]", "[SEP]", *sorted(set(WORDS)), "##s", "##ing", "##ed", "1", "2", "3", "."]
    rng = np.random.default_rng(7)
    m = rng.normal(size=(len(vocab), 32)).astype(np.float32)
    q, s = quantize_rows(m)
    (d / "vocab.txt").write_text("\n".join(vocab))
    q.tofile(d / "embeddings.i8")
    s.tofile(d / "scales.f32")
    (d / "config.json").write_text(
        json.dumps(
            {
                "name": "tiny-test",
                "dim": 32,
                "vocab_size": len(vocab),
                "normalize": True,
                "lowercase": True,
                "strip_accents": True,
                "unk_token": "[UNK]",
                "continuing_prefix": "##",
                "max_input_chars_per_word": 100,
            }
        )
    )
    return d


def make_data_dir(data: Path, model: Path, link: bool = True) -> Path:
    """A data/ folder with three real-looking documents, the tiny model, and a built index."""
    import shutil

    from regcopilot.index import build

    data.mkdir(parents=True, exist_ok=True)
    if link:
        (data / "model").symlink_to(model)
    else:
        shutil.copytree(model, data / "model", dirs_exist_ok=True)
    corpus = data / "corpus"
    save(
        rbi.parse_page(
            (FIX / "rbi_notification_13700.html").read_text(), "https://rbi/n/13700", "notification", "rbi-n-13700"
        ),
        corpus,
    )
    save(
        rbi.parse_page(
            (FIX / "rbi_md_13141_excerpt.html").read_text(), "https://rbi/md/13141", "master_direction", "rbi-md-13141"
        ),
        corpus,
    )
    save(
        Document(
            id="sebi-c-100400",
            regulator="SEBI",
            kind="circular",
            title="Review of Coverage of Settlement Guarantee Fund for Commodity Derivatives Segment",
            date="2026-03-16",
            url="https://sebi/c/100400",
            number="HO/47/16/14(1)2026-MRD-POD1/I/7115/2026",
            department="Market Regulation",
            blocks=[
                Block(
                    "p",
                    "1. The Settlement Guarantee Fund of a clearing corporation shall cover the "
                    "commodity derivatives segment.",
                    "1",
                ),
                Block(
                    "p",
                    "2. Clearing corporations shall review the coverage of the fund every month and report to SEBI.",
                    "2",
                ),
            ],
        ),
        corpus,
    )
    build(data)
    return data


@pytest.fixture(scope="session")
def tiny_model(tmp_path_factory) -> Path:
    return make_tiny_model(tmp_path_factory.mktemp("model"))


@pytest.fixture(scope="session")
def data_dir(tmp_path_factory, tiny_model) -> Path:
    return make_data_dir(tmp_path_factory.mktemp("data"), tiny_model)
