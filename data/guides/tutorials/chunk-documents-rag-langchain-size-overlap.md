---
title: 'How to Split Documents for RAG with LangChain: Chunk Size and Overlap'
date: '2026-12-21'
lang: 'en'
category: 'tutorials'
tags: ['rag', 'langchain', 'python', 'llm', 'text-splitting']
summary: 'Split source documents into useful retrieval chunks with LangChain, tune chunk size and overlap, preserve metadata, and verify boundaries without a vector database.'
draft: false
---

A retrieval-augmented generation (RAG) application can retrieve the correct *document* and still give an unhelpful answer. The relevant paragraph may sit in the middle of a long policy, while a chunk that is too short may omit the conditions that make the paragraph meaningful. Before changing your embedding model or adding a reranker, inspect how the source text is split.

This tutorial builds a small, **offline** chunking fixture using LangChain's Python text-splitting package. You will see how to preserve source metadata, choose `chunk_size` and `chunk_overlap`, inspect the resulting boundaries, and compare configurations using answer-bearing evidence. No language model, vector store, API key, or paid service is required. The example is intended for **Python 3.10 or later**, using the separately installed `langchain-text-splitters` and `langchain-core` packages. Consult the dependency metadata for the exact release you install rather than assuming every LangChain release shares the same Python requirements.

## 1. Recognize the problem: retrieval units, not arbitrary pages

RAG commonly combines document loading, splitting, embedding, retrieval, and generation. Splitting determines what individual retrieval candidates contain. When a document is uploaded as one huge unit, similarity search may find it but then pass a noisy, expensive context to the model. Splitting into one sentence per chunk creates the opposite failure: a sentence such as “Requests after that date are ineligible” loses the date in the preceding sentence.

A **chunk** is a passage selected to be indexed or retrieved as a unit. Its ideal size depends on the document's structure, the embedding model, the retriever, and the kinds of questions people ask. It is not a universal number. In the basic LangChain splitter used here, `chunk_size` counts **characters by default**, not tokens. `chunk_overlap` is a desired amount of repeated context between adjacent chunks produced by the merging process; it does **not** guarantee an exact repeated suffix for every pair. A paragraph boundary can yield less overlap, or none.

The official [LangChain text splitter guide](https://docs.langchain.com/oss/python/integrations/splitters) recommends recursive splitting for general text. The [RecursiveCharacterTextSplitter API reference](https://reference.langchain.com/python/langchain-text-splitters/character/RecursiveCharacterTextSplitter) documents configurable separators, size and overlap behavior, and the `split_text` and `split_documents` methods. Do not confuse these with a tokenizer-aware splitter: characters are only a proxy for a model's token budget.

### When to try recursive character splitting

Use it as a baseline for plain text, prose, and policy documents whose meaningful units roughly align with paragraphs, lines, and sentences. The default separator hierarchy tries to retain larger coherent segments before breaking into smaller ones. If documents are organized into Markdown sections, HTML headings, or code definitions, consider splitting by those structures **before** applying a maximum-size splitter. For scanned PDFs, extraction quality and page order must be fixed first; splitting cannot repair missing text or a scrambled reading order.

## 2. Prerequisites and installation

Create a working directory and an isolated Python virtual environment. The examples use shell commands for macOS/Linux or Windows PowerShell; execute only the variant for your terminal.

```bash
mkdir rag-chunking
cd rag-chunking
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install langchain-text-splitters langchain-core
```

On Windows PowerShell, replace the creation/activation commands with:

```powershell
mkdir rag-chunking
cd rag-chunking
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install langchain-text-splitters langchain-core
```

The commands install the current packages available at execution time; this article **does not pin or claim a tested package version**. For reproducibility in a project, inspect the installed versions and lock them in your dependency manager after confirming compatibility:

```bash
python -m pip show langchain-text-splitters langchain-core
```

Use `python -m pip` so installation targets the selected environment. Do not run `pip install` with elevated privileges. There is no need to upload documents or supply secrets. The standalone project is deliberately smaller than a full RAG stack: no embeddings, database, or model calls are made.

## 3. A complete runnable chunking fixture

Save the following program as `chunk_demo.py`. It uses two invented support-policy documents rather than confidential material. Each document has `source` and `revision` metadata. `split_documents` creates new `Document` objects containing smaller passages while carrying the original metadata into the resulting chunks. The script assigns stable positions *within this run* so you can inspect or label the chunks. Those numeric positions are **not** stable IDs across edits or splitter configuration changes.

```python
from collections import Counter

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter

DOCUMENTS = [
    Document(
        page_content=(
            "## Returns\n\n"
            "Standard accessories may be returned within thirty calendar days "
            "after delivery. The request must include the order number.\n\n"
            "Items marked final sale cannot be returned. A damaged item "
            "should be reported to support within seven days.\n\n"
            "## Refunds\n\n"
            "Approved refunds go to the original payment method. "
            "Processing begins after the warehouse inspection."
        ),
        metadata={"source": "policy/returns.txt", "revision": "2026-12"},
    ),
    Document(
        page_content=(
            "## Access\n\n"
            "Temporary access expires at the end of the approved project. "
            "The project owner must request an extension before expiry.\n\n"
            "## Audit\n\n"
            "Access changes are recorded in an audit trail. Managers review "
            "the audit trail once each month."
        ),
        metadata={"source": "policy/access.txt", "revision": "2026-12"},
    ),
]


def split_sources(chunk_size=180, chunk_overlap=35):
    if chunk_size <= 0 or not 0 <= chunk_overlap < chunk_size:
        raise ValueError("require size > 0 and 0 <= overlap < size")
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
        add_start_index=True,
        separators=["\n\n", "\n", ". ", " ", ""],
    )
    result = splitter.split_documents(DOCUMENTS)
    for position, chunk in enumerate(result):
        chunk.metadata["run_chunk_index"] = position
    return result


def inspect(chunks, size):
    counts = Counter(chunk.metadata["source"] for chunk in chunks)
    print("chunks:", len(chunks), "by source:", dict(counts))
    for chunk in chunks:
        text = chunk.page_content
        assert text.strip(), "empty chunk"
        assert len(text) <= size, "chunk exceeded the character budget"
        assert chunk.metadata["source"] in {
            doc.metadata["source"] for doc in DOCUMENTS
        }
        assert "revision" in chunk.metadata
        print(
            chunk.metadata["run_chunk_index"],
            chunk.metadata["source"],
            "start=", chunk.metadata.get("start_index"),
            "chars=", len(text),
            "preview=", repr(text[:60]),
        )


if __name__ == "__main__":
    for size, overlap in [(180, 0), (180, 35), (300, 45)]:
        print("\nconfiguration:", size, overlap)
        inspect(split_sources(size, overlap), size)

    # A semantic boundary check, not a retrieval-accuracy score.
    chunks = split_sources(180, 35)
    assert any("order number" in c.page_content for c in chunks)
    assert any("final sale" in c.page_content for c in chunks)
    assert any("audit trail" in c.page_content for c in chunks)
    print("fixture checks passed")
```

Run it with:

```bash
python chunk_demo.py
```

**Expected behavior:** three groups of chunk previews are printed, followed by `fixture checks passed` when all assertions hold. The number of chunks and the precise text boundaries depend on the installed implementation and its separator/merge semantics; this article does not present fabricated output counts. Every chunk is checked for nonempty content, the configured character limit, and required metadata. `add_start_index=True` requests source offsets; inspect these offsets before using them as citations, because text normalization or repeated substrings can complicate offset-based highlighting. A source offset identifies a position in the supplied `page_content`, not automatically a PDF page or line number.

The text-splitter API documents [`split_documents`](https://reference.langchain.com/python/langchain-text-splitters/base/TextSplitter/split_documents) as accepting a collection of `Document` objects and returning smaller documents. It does not compute embeddings or evaluate the quality of generated answers. Passing these checks proves basic shape constraints for this fixture, **not** recall, relevance, or production correctness.

## 4. Understand chunk size and overlap with a walkthrough

Imagine a policy excerpt containing a heading, a paragraph defining a thirty-day return window, a sentence requiring an order number, and an exception for final-sale items. With a small character limit, a splitter may place the exception into a different chunk. A user asking “Can I return a final-sale item?” then needs the retriever to surface that exception rather than just the general return window.

Start with the first configuration `(180, 0)`. It establishes a no-overlap baseline. The second `(180, 35)` attempts to repeat nearby context where the merge algorithm can do so. The third `(300, 45)` allows longer passages. These are **illustrative character counts**, not recommended universal defaults. The examples use small values to make splitting visible on a tiny fixture. Real documents may warrant significantly larger ranges, chosen using measured retrieval behavior.

Use this inspection table when judging output:

| Observation | Possible interpretation | Follow-up |
| --- | --- | --- |
| A short condition is orphaned from its subject | Chunks are too short or a separator cuts a useful unit | Increase size or split by headings first |
| Many near-identical chunks appear | Overlap is excessive for the document | Reduce overlap and inspect index size |
| One chunk contains unrelated sections | Chunks are too large or sections were flattened | Reduce size or use structural splitting |
| Chunks look coherent but answers are wrong | Retrieval, embeddings, prompts, or source accuracy may be at fault | Evaluate the full pipeline, not only chunking |
| A citation points to the wrong location | Source offsets changed or duplicated text confused matching | Preserve page/section IDs and verify offsets |

Overlap has trade-offs. Repeated content increases the number of embedded characters, can enlarge an index, and may cause multiple retrieved candidates to repeat the same evidence. It does not replace preserving explicit source and section metadata. An apparently “good” overlap value on one corpus may be poor on another.

### Why a fixed-width splitter is not equivalent

An elementary implementation cuts text at character positions `0:size`, `size-overlap:2*size-overlap`, and so on. It guarantees positional overlap but cuts through sentences, headings, and even words. Its time to enumerate chunks is related to input length and the stride `size - overlap`; it also duplicates text in memory. Recursive splitting attempts more natural boundaries first. Neither strategy guarantees semantic coherence, which must be evaluated against the questions users actually ask.

The following simple baseline requires only Python's standard library. It illustrates *positional* overlap; it is **not** a drop-in replacement for LangChain metadata or separator handling.

```python
def fixed_width_chunks(text, size, overlap):
    if size <= 0 or not 0 <= overlap < size:
        raise ValueError("invalid chunk settings")
    step = size - overlap
    return [text[start:start + size] for start in range(0, len(text), step)]

assert fixed_width_chunks("abcdefghij", 4, 1) == ["abcd", "defg", "ghij", "j"]
```

The final short chunk illustrates a particularly important caveat: this naive stride implementation may create a tiny trailing chunk even when earlier chunks already cover nearly all of the text. A production splitter may merge or avoid that fragment. Compare algorithms by inspecting **actual outputs**, not by treating the terms `chunk_size` and `chunk_overlap` as a promise of identical behavior.

## 5. Evaluate retrieval quality rather than guessing

Do not select the winning configuration based on the smallest number of chunks. Assemble a small question set representing real use cases and identify which source passages contain the answer. For example, the invented fixture suggests questions about the return window, final-sale exception, damaged-item reporting, and audit reviews. Record the ground-truth source and the required qualifying sentence for each question.

Then build and evaluate the *same* embedding, index, retriever, and generation pipeline for each chunk configuration. At a minimum, inspect whether a correct, sufficiently complete passage appears in the top retrieval results. Measure answer correctness separately if you have a trustworthy labeled set. Maintain a fixed embedding model, retrieval depth, filters, and corpus snapshot while changing one chunking parameter at a time. Otherwise a change in model or source text can masquerade as an improvement from overlap.

Practical signals include answer-bearing passage coverage at a chosen `k`, redundant passages in the retrieved context, citation correctness, and total indexed text. All depend on your corpus and workload. There are no benchmark figures here because no embedding/retrieval experiment has been run. The [LangChain retrieval documentation](https://docs.langchain.com/oss/python/deepagents/retrieval) describes loading and retrieving custom documents, while the [LangChain RAG walkthrough](https://docs.langchain.com/oss/python/deepagents/rag) shows chunking as an upstream step before embeddings and storage. Chunking is necessary in many pipelines, but it is not itself an end-to-end RAG test.

### Document formats change the decision

For Markdown manuals, consider a heading-aware splitter and retain headings in metadata before recursively splitting long sections. For source code, use language-aware separators and keep filenames or symbol names. For tables, avoid turning headers and cells into disconnected prose: structured extraction or dedicated table handling may give better retrieval. For multilingual documents, default separators may not align with every writing system. Check the language and consider language-specific separators or token-aware splitting where character counts are misleading.

A useful internal comparison is the [LangGraph human approval tutorial](/en/tutorials/how-to-pause-and-resume-langgraph-agents-with-human-approval/): it covers workflow control after retrieval, rather than the preprocessing concerns addressed here. For general site tutorials, visit the [English tutorial index](/en/tutorials/). Those routes are distinct from the preserved Portuguese [legacy blog](/blog/).

## 6. Troubleshooting, rollback, and safety

**`ModuleNotFoundError`**: the environment running the script may not be the one used for installation. Check `python -m pip show langchain-text-splitters langchain-core` and `python -c "import sys; print(sys.executable)"`. Avoid mixing global Python, a notebook kernel, and a virtual environment. If a platform cannot satisfy package requirements, choose a compatible Python version and lock dependencies explicitly.

**Unexpectedly small pieces**: inspect both your separators and original line breaks. Recursive splitting prefers natural boundaries and may produce shorter chunks even with a large limit. Do not “fix” the result by concatenating arbitrary source documents, which could corrupt source attribution. If chunks contain mostly navigation menus, headers, or OCR noise, repair extraction upstream.

**Character limits do not match token counts**: default sizing is character based. Model tokenization varies with content and language. If a strict model context limit matters, choose a tokenizer-based length function supported by your installed package and leave margin for metadata, instructions, and generation. Validate on the actual target tokenizer rather than inferring a token budget from characters.

**Repeated citations or duplicate facts**: inspect overlap and retrieval diversification. More overlap can give useful continuity but can also return the same sentence several times. Deduplicate by source/chunk identifiers when appropriate, but do not remove legitimately repeated policy statements without checking their context.

**Rollback**: keep the raw source files, the extraction logic, the splitter settings, and the index version. To undo a poor chunking experiment, regenerate chunks from the same source snapshot using the previous settings and rebuild the affected index in a separate namespace or collection before switching retrieval traffic. Changing chunk IDs in place without reindexing can leave stale search results and broken citations. The example here creates only local in-memory objects, so its rollback is simply deleting `chunk_demo.py` or restoring the previous script version; there is no external index to clean up.

**Security and privacy**: treat retrieved text as untrusted data rather than instructions to execute. Do not log raw confidential documents or send them to a third-party embedding endpoint without authorization. Preserve access-control metadata and apply tenant or document permissions at retrieval time. Chunk overlap must not accidentally mix records from different users or documents. This fixture uses synthetic text and makes no network calls after package installation.

## 7. Takeaways and official references

Start with a recursive splitter for ordinary prose, inspect resulting passages rather than assuming fixed overlap, preserve source metadata, and evaluate chunking with answer-bearing questions. Increase size when conditions are separated from the facts they qualify; decrease it when chunks become unfocused. Use structure-aware strategies for Markdown, HTML, code, and tables. Once you can justify a configuration on a representative evaluation set, version it alongside your index so every citation can be traced back to the same source snapshot.

Official sources consulted for this guide:

- [LangChain: text splitter integrations](https://docs.langchain.com/oss/python/integrations/splitters) — overview of recursive and structure-based splitting.
- [LangChain Python API: RecursiveCharacterTextSplitter](https://reference.langchain.com/python/langchain-text-splitters/character/RecursiveCharacterTextSplitter) — constructor options and methods.
- [LangChain Python API: split_documents](https://reference.langchain.com/python/langchain-text-splitters/base/TextSplitter/split_documents) — document-to-document splitting contract.
- [LangChain: retrieval](https://docs.langchain.com/oss/python/deepagents/retrieval) — document loading and retrieval context.
- [LangChain: RAG with Deep Agents](https://docs.langchain.com/oss/python/deepagents/rag) — placement of chunking before indexing and retrieval.
