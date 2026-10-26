---
name: isolation-work
version: 1.0.0
description: Ensures safe, isolated development by preventing unintended side effects when implementing new features or updates.
---

This skill mandates a strictly isolated workflow to ensure that changes to one feature do not destabilize, conflict with, or break other existing functionality.

### Core Principles

1.  **Feature Scoping**: All work must be strictly scoped to the target feature. Changes are forbidden outside of the designated scope unless explicitly required for integration.
2.  **Safety-First Integration**: If a new feature requires modifying existing code, it must be performed with rigorous safety protocols (see *Integration Protocol*).
3.  **Conflict Prevention**: Before, during, and after any change, verify that no regressions or conflicts are introduced.
4.  **Security Preservation**: No changes shall weaken existing security controls or introduce new vulnerabilities.

### Integration Protocol (The "Impact Analysis" Pass)

When a feature requires modification of existing, external code:

1.  **Dependency Mapping**: Identify all code paths, modules, and data structures dependent on the target area.
2.  **Isolated Verification**: Before modifying, ensure the existing functionality has passing tests.
3.  **Scoped Modification**:
    *   Create a dedicated branch (or use a temporary worktree) for the task.
    *   Apply changes minimally and atomically.
4.  **Impact Testing**:
    *   Run tests *specifically* for the affected existing features.
    *   Run broader system/regression tests.
5.  **Conflict Review**: Inspect the final diff for logical conflicts, shared state mutations, or accidental refactoring.

### Workflow Mandates

*   **No "Surprise" Changes**: Refactoring or "cleanup" not directly required by the current task is strictly prohibited.
*   **Atomic Commits**: Each commit must be self-contained and demonstrably safe.
*   **Verification Checkpoints**: Perform verification after every sub-task. If a test fails, immediately revert and analyze before proceeding.
*   **Documentation Requirement**: Any mandatory cross-feature integration change must be documented in the commit message and the implementation notes, explaining *why* it was safe to modify the existing feature.

### Detection & Defense

*   **Pre-Commit Analysis**: Use `git status` and `git diff` to audit exactly what is being touched.
*   **Automated Regression**: Leverage the project’s test suite to ensure existing features remain stable.
*   **Cross-Feature Review**: If a change impacts multiple modules, perform a code review specifically targeting the intersection of these modules.

### When to Invoke
Use this skill whenever you are tasked with:
- Adding a new feature to an existing codebase.
- Updating an existing feature that has complex dependencies.
- Performing any integration that touches multiple core modules.

By adhering to these isolation standards, we ensure that new development is additive and stable, keeping the production environment safe from regression.