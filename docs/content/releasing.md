---
title: Releasing
description: Release environments, version alignment with A13n Service, publishing workflow, and post-release verification.
---

A13n Claw publishes a GitHub Release with generated notes, a wheel, and a source distribution. Once GitHub serves both validated artifacts, the workflow publishes the same distributions to PyPI and packages the same wheel in a multi-architecture GHCR image (`linux/amd64` and `linux/arm64`). The documentation site deploys automatically from `main` to Cloudflare Workers (`https://a13n-claw.wh1isper.top`).

## Version alignment with A13n Service

Claw and A13n Service share a minor compatibility line with independent patch releases—for example, Claw `1.9.x` declares `a13n-service>=1.9.0,<1.10.0` in `pyproject.toml`.

- `pyproject.toml` keeps version `0.0.0` in Git; the release workflow injects the exact tag version during build.
- PR CI and tagged releases build against the locked Service patch in `uv.lock` and matching digest-pinned base image in `deploy/docker/service-image.lock`. When updating those pins, `make image-check` verifies that Claw preserves the base image's SQLAlchemy, Alembic, FastAPI, and Starlette versions.
- Stable tags (`X.Y.Z`) advance the GHCR `latest` tag; release candidates (`X.Y.Z-rc.N`) publish only their exact version tag.
- Main-branch pushes trigger the **Development Image** workflow, publishing `ghcr.io/wh1isper/a13n-claw:dev` against the latest compatible stable Service patch.

## GitHub environments and secrets

Configure two GitHub Actions environments in `Wh1isper/a13n-claw` under **Settings → Environments**:

| Environment | Allowed refs           | Secret                  | Purpose                                     |
| ----------- | ---------------------- | ----------------------- | ------------------------------------------- |
| `pypi`      | `release/a13n-claw-v*` | `PYPI_TOKEN`            | Publish `a13n-claw` wheel and sdist to PyPI |
| `docs`      | `main`                 | `CLOUDFLARE_API_TOKEN`  | Deploy static docs to Cloudflare Workers    |
| `docs`      | `main`                 | `CLOUDFLARE_ACCOUNT_ID` | Select the target Cloudflare account        |

- **GHCR:** Uses the workflow's automatic `GITHUB_TOKEN` (`packages: write`). After the first image publication, set GHCR package visibility to **Public** for anonymous pulls.
- **Docs deployment gate:** Set the repository Actions variable `DOCS_DEPLOY_ENABLED` to `true` after configuring Cloudflare credentials. Pull requests build and link-check the docs without deployment credentials; pushes to `main` deploy automatically via `docs/wrangler.jsonc`.

## Cut a release

1. Verify that **CI** and **Site** have both passed on the exact `main` commit you intend to tag (the Release workflow enforces both statuses).
2. Create and push the release tag:

```bash
git tag release/a13n-claw-vX.Y.Z
git push origin release/a13n-claw-vX.Y.Z
```

3. Monitor the **Release** workflow: artifact build and validation → public GitHub Release → PyPI → GHCR. The GitHub Release appears before the official image is ready.

## Post-release verification and recovery

Verify the published PyPI wheel and App entry point (replace `X.Y.Z` with the released version):

```bash
uv run --no-project --python 3.13 --with a13n-claw==X.Y.Z python -c \
  'from importlib.metadata import version; from a13n_claw.service_app.app import definition; print(version("a13n-claw"), definition().app_id)'
```

Verify the published GHCR manifest and anonymous pull:

```bash
docker buildx imagetools inspect ghcr.io/wh1isper/a13n-claw:X.Y.Z
```

For a transient failure, inspect the failed job and which channels already published. Use **Re-run failed jobs** to reuse the original `python-dist` artifact. The workflow accepts an existing public GitHub Release when both asset SHA-256 digests match the original build. PyPI similarly checks existing files before retrying an upload.

If a draft or incomplete release blocks the workflow, retrieve the original validated `python-dist` artifact from the successful build job. Confirm the tag and release type. For a draft, attach both original files and publish it, then rerun the failed job. For an already public release, restore missing files only if GitHub permits it and you can verify the original bytes. If a public release has different bytes, the original artifacts are unavailable, or immutable release settings prevent repair, cut a new patch version. Keep the existing tag unchanged.
