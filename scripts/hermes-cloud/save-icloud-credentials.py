#!/usr/bin/env python3
"""Enter existing Apple credentials privately on the personal VM.

Run as the hermes user. This saves credentials only; it does not enable MCP,
contact Apple, or print credential values.
"""

import getpass
import json
import os
from pathlib import Path
import re
import tempfile


def main():
    if os.geteuid() == 0 or Path.home() != Path('/srv/hermes'):
        raise SystemExit('Run this script as the hermes user on the personal VM.')
    if not os.isatty(0):
        raise SystemExit('An interactive terminal is required for hidden input.')
    print('Enter your existing Apple credentials. Both inputs are hidden.')
    username = getpass.getpass('Apple Account email (hidden): ').strip()
    password = getpass.getpass('App-specific password (hidden): ').strip()
    if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', username):
        raise SystemExit('Email format invalid; nothing saved.')
    if not re.fullmatch(r'[a-z]{4}(?:-[a-z]{4}){3}', password):
        raise SystemExit('Expected an Apple app-specific password; nothing saved.')
    target = Path.home() / '.hermes' / '.env'
    if target.is_symlink():
        raise SystemExit('Refusing a symlink for the secret file.')
    target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    original = target.read_text() if target.exists() else ''
    keys = {'ICLOUD_USERNAME': username, 'ICLOUD_APP_PASSWORD': password}
    lines = [line for line in original.splitlines()
             if not re.match(r'^\s*(?:export\s+)?(?:ICLOUD_USERNAME|ICLOUD_APP_PASSWORD)\s*=', line)]
    lines.extend(f'{key}={json.dumps(value)}' for key, value in keys.items())
    fd, temporary = tempfile.mkstemp(prefix='.icloud-env-', dir=target.parent)
    try:
        with os.fdopen(fd, 'w') as output:
            os.fchmod(output.fileno(), 0o600)
            output.write('\n'.join(lines) + '\n')
            output.flush()
            os.fsync(output.fileno())
        os.replace(temporary, target)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)
    print('Credentials saved privately (0600). Calendar access is still disabled.')


if __name__ == '__main__':
    main()
