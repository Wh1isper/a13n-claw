"""Release compatibility and image selection contracts."""

from pathlib import Path
from tomllib import loads

import pytest
from packaging.specifiers import SpecifierSet

from scripts import prepare_release, service_version


def project(requirement="a13n-service>=0.9.0,<0.10.0"):
    return {"project": {"dependencies": [requirement]}}


def test_release_version_matches_minor_line(tmp_path):
    source = Path("pyproject.toml").read_text()
    spec, _ = service_version.service_line(loads(source))
    assert "1.9.0rc1" not in spec
    assert "1.9.0" in spec
    assert "1.10.0" not in spec
    for release, expected in (("1.9.0", "1.9.0"), ("1.9.0-rc.1", "1.9.0rc1")):
        path = tmp_path / "pyproject.toml"
        path.write_text(source)
        prepare_release.prepare(path, release)
        assert loads(path.read_text())["project"]["version"] == expected
    for release in ("1.8.1", "1.10.0", "0.0.0", "1.9.0-rc.0"):
        path = tmp_path / "pyproject.toml"
        path.write_text(source)
        with pytest.raises(ValueError):
            prepare_release.prepare(path, release)
        assert path.read_text() == source


@pytest.mark.parametrize(
    "requirement",
    [
        "a13n-service==0.9.0",
        "a13n-service>=0.9.0",
        "a13n-service>=0.9.0,<0.11.0",
        "a13n-service>=0.9.0,<0.10.0,!=0.9.2",
        "a13n-service>=0.9.0rc1,<0.10.0",
    ],
)
def test_rejects_ambiguous_or_unbounded_service_range(requirement):
    with pytest.raises(ValueError):
        service_version.service_line(project(requirement))


def test_resolves_latest_non_yanked_stable_and_locked():
    spec, line = service_version.service_line(project())
    releases = {
        "0.9.0": [{"yanked": False}],
        "0.9.2": [{"yanked": True}],
        "0.9.3rc1": [{"yanked": False}],
        "0.9.4": [{"yanked": True}, {"yanked": False}],
        "0.9.5": [],
        "0.9.9.dev1": [{"yanked": False}],
        "0.10.0": [{"yanked": False}],
        "invalid": [{"yanked": False}],
    }
    lock = {"package": [{"name": "a13n-service", "version": "0.9.0"}]}
    assert line == (0, 9)
    assert service_version.latest_version(releases, spec) == "0.9.4"
    assert service_version.resolve("locked", project(), lock) == "0.9.0"
    assert service_version.resolve("latest", project(), lock, releases) == "0.9.4"
    with pytest.raises(ValueError):
        service_version.latest_version({"0.9.2": [{"yanked": True}]}, spec)
    with pytest.raises(ValueError):
        service_version.locked_version(
            {"package": [{"name": "a13n-service", "version": "0.10.0"}]}, spec
        )


def test_docker_defaults_match_lock():
    lock = {"package": [{"name": "a13n-service", "version": "0.9.0"}]}
    docker = (
        "ARG SERVICE_IMAGE=ghcr.io/converge-ai-labs/a13n-service:0.9.0\nARG SERVICE_VERSION=0.9.0\n"
    )
    assert service_version.validate_defaults(project(), lock, docker) == "0.9.0"
    for bad in (
        docker.replace("SERVICE_VERSION=0.9.0", "SERVICE_VERSION=0.9.2"),
        docker.replace(":0.9.0", ":0.9.2"),
    ):
        with pytest.raises(ValueError):
            service_version.validate_defaults(project(), lock, bad)
    assert "0.9.0" in SpecifierSet(str(service_version.service_line(project())[0]))
