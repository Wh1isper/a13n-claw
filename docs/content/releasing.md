---
title: Releasing
description: Release environments, version alignment with A13n Service, publishing workflow, and post-release verification.
---

a13n Claw publishes three synchronized artifacts from every release tag: a Python package on PyPI, a multi-architecture container image (`linux/amd64` and `linux/arm64`) on GHCR, and a GitHub Release with generated notes. The documentation site deploys automatically from `main` to Cloudflare Workers (`https://a13n-claw.wh1isper.top`).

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

3. Monitor the **Release** workflow until all jobs complete (PyPI publish, multi-arch GHCR image build & push, and GitHub Release creation).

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

If a release job fails transiently, diagnose the failure and use **Re-run failed jobs** (`uv publish --check-url` tolerates an already-published version and existing GitHub Releases stay intact). Keep tags immutable; cut a new patch version whenever source changes are required.
