# Continuous integration

Pull requests and merges to `master` run the package checks on Node 24. CI rebuilds the committed bundle, checks the pack list and verifies the generated documentation. The install job checks a pinned OpenCode 2.6.7 installation. The native job installs the verified Linux release and runs the CPU tests and packed host exercise.

Strict MkDocs, repository standards, workflow lint and brand checks run alongside the package checks. The aggregate `ci` job requires every job to pass. Use the [release procedure](release.md) only after CI passes. The repository check calls the pinned `reusable-repository-check-v2.yml` workflow, which also scans loaded assets on the built site and requires `docs/llms.txt` to be non-empty.
