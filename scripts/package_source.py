"""Create and verify a source-only ZIP with frontend, backend and handoff docs."""
import argparse
import os
from pathlib import Path, PurePosixPath
import zipfile

root = Path(__file__).resolve().parents[1]
source_directories = ('backend', 'frontend', 'scripts', 'docs', '.github')
source_files = (
    '.gitignore', 'package.json', 'README.md', 'INSTALL_AND_RUN.txt',
    'MPSC_Staff_Nurse_Master_Development_Plan.md', 'TEAM_HANDOFF.md',
    'Dockerfile', '.dockerignore', '.gitattributes', 'render.yaml',
)
excluded_directories = {
    'node_modules', 'dist', '.venv', 'venv', '.git', '.pytest_cache',
    '__pycache__', 'coverage', 'test-artifacts', '.idea', '.vscode',
}
excluded_suffixes = {
    '.zip', '.pyc', '.pyo', '.log', '.db', '.sqlite', '.sqlite3',
    '.pem', '.key', '.p12', '.pfx', '.bak', '.tsbuildinfo', '.local',
}
archive_root = 'Achivers-Academy/'


def excluded(relative):
    parts = relative.parts
    name = relative.name.lower()
    return (
        any(part.lower() in excluded_directories or part.lower().startswith('.vite') for part in parts)
        or tuple(part.lower() for part in parts[:2]) == ('backend', 'data')
        or (name.startswith('.env') and name != '.env.example')
        or name in {'.jwt-secret', '.npmrc', '.pypirc'}
        or relative.suffix.lower() in excluded_suffixes
        or name.endswith(('-wal', '-shm', '-journal'))
    )


def source_paths():
    for name in source_files:
        yield root / name
    for name in source_directories:
        for directory, names, files in os.walk(root / name, followlinks=False):
            current = Path(directory)
            names[:] = [
                name for name in names
                if not excluded((current / name).relative_to(root))
                and not (current / name).is_symlink()
                and (current / name).resolve().is_relative_to(root)
            ]
            for name in sorted(files):
                yield current / name


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', default='Achivers-Academy-Dynamic.zip', help='ZIP filename in the project root; existing files are preserved.')
    args = parser.parse_args()
    if Path(args.output).name != args.output or not args.output.lower().endswith('.zip'):
        parser.error('--output must be a ZIP filename without a directory.')
    output = root / args.output
    suffix = 2
    while output.exists():
        output = root / f'{Path(args.output).stem}-{suffix}.zip'
        suffix += 1
    required = {
        *source_files, 'backend/requirements.txt', 'backend/app/main.py',
        'backend/.env.example', 'backend/fixtures/demo.json', 'frontend/package.json',
        'frontend/package-lock.json', 'frontend/index.html', 'frontend/src/main.tsx',
        'scripts/dev.mjs', 'scripts/setup.mjs', 'scripts/package_source.py',
    }
    paths = sorted(
        (path for path in source_paths()
         if not excluded(path.relative_to(root)) and not path.is_symlink()
         and path.resolve().is_relative_to(root)),
        key=lambda path: path.relative_to(root).as_posix(),
    )
    included = {path.relative_to(root).as_posix() for path in paths if path.is_file()}
    missing = required - included
    if missing:
        raise RuntimeError(f'Missing required source files: {sorted(missing)}')
    with zipfile.ZipFile(output, 'x', compression=zipfile.ZIP_DEFLATED) as archive:
        for path in paths:
            if path.is_file():
                archive.write(path, archive_root + path.relative_to(root).as_posix())
    with zipfile.ZipFile(output) as archive:
        if archive.testzip() is not None:
            raise RuntimeError('Archive integrity check failed.')
        entries = archive.namelist()
        if len(entries) != len(set(entries)):
            raise RuntimeError('Archive contains duplicate paths.')
        for entry in entries:
            parts = PurePosixPath(entry).parts
            if not entry.startswith(archive_root) or '..' in parts or excluded(PurePosixPath(*parts[1:])):
                raise RuntimeError(f'Unexpected archive entry: {entry}')
        if not {archive_root + name for name in required}.issubset(entries):
            raise RuntimeError('Archive is missing required files.')
    print(f'Created {output.name}: {len(entries)} files, {output.stat().st_size / 1024:.1f} KB. Source contents and CRC verified; dependencies, private environment files and local data excluded.')


if __name__ == '__main__':
    main()
