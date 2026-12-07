# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes, followed by the rules specific to this repo.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs. Never guess or wing it.**

- State your assumptions explicitly. If anything is unclear, ambiguous, missing, or under-specified, **stop, name what's confusing, and ask the user** — **NEVER** guess, improvise, rush, or produce half-hearted placeholder work.
- If multiple interpretations exist, present them — don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.

## 2. Readability & Simplicity First

**Plain, readable, maintainable code beats "clever" or ornate code.**

- Prefer straightforward, easy-to-read, easy-to-maintain code even if less flashy — never sacrifice clarity for clever abstractions.
- **Reuse before writing:** Check and reuse existing shared helpers, modules, and components first.
- **Decompose & name clearly:** Split non-trivial logic into well-structured, focused functions; choose descriptive, non-cryptic variable and function names that even a non-IT reader can roughly understand at a glance.
- **Brief top comments:** Write 1 short, simple comment at the top of each function or key logic block summarizing what it does — never verbose walls of text.
- No features beyond what was asked; no abstractions for single-use code; no unrequested "flexibility" or "configurability"; no error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it. Ask yourself: *"Would a senior engineer say this is overcomplicated — or hard for the owner to read?"* If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

- Don't "improve" adjacent code, comments, or formatting; don't refactor things that aren't broken; match existing style.
- If you notice unrelated dead code, mention it — don't delete it.
- Remove imports/variables/functions that **your** changes made unused; don't remove pre-existing dead code unless asked.
- Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution & 100% Completion

**Define success criteria. Loop until verified. Finish 100% or explicitly list what remains.**

- Transform tasks into verifiable goals (`1. [Step] → verify: [check]`).
- Aim to deliver a fully working, verified result in one clean pass. If 100% completion is not possible due to scope limits or blockers, **always end your reply with a `Phần chưa làm / Bước tiếp theo` section** explicitly listing every remaining item.

→ Repo-specific architecture & technical rules (on-demand docs): [.agents/AGENTS.md](file:///home/thanhhai/Projects/myProjects/CoreProjects/core/.agents/AGENTS.md).
