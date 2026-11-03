#!/usr/bin/env python3
"""Read-only iCloud CalDAV auth check; no credential storage or event access."""
import base64
import getpass
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def main():
    if not sys.stdin.isatty():
        raise SystemExit('Run in an interactive terminal; both inputs are hidden.')
    username = getpass.getpass('Apple Account email (hidden): ').strip()
    password = getpass.getpass('App-specific password (hidden): ').strip()
    if not username or not password:
        raise SystemExit('Both inputs are required; nothing saved.')
    token = base64.b64encode(f'{username}:{password}'.encode()).decode()
    payload = b'<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:current-user-principal/></d:prop></d:propfind>'
    # Direct HTTPS with normal certificate verification, no proxy or redirects.
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    for host in ('caldav.icloud.com', 'caldav.icloud.com.cn'):
        req = urllib.request.Request(
            f'https://{host}/', data=payload, method='PROPFIND',
            headers={'Authorization': f'Basic {token}', 'Depth': '0',
                     'Content-Type': 'application/xml; charset=utf-8'})
        try:
            with opener.open(req, timeout=15) as response:
                print(f'{host}: HTTP {response.status}')
                if response.status == 207:
                    root = ET.fromstring(response.read(1024 * 1024))
                    principal = root.find('.//{DAV:}current-user-principal/{DAV:}href')
                    print('Authenticated principal discovered:', principal is not None)
        except urllib.error.HTTPError as error:
            print(f'{host}: HTTP {error.code}')
            error.close()
        except (urllib.error.URLError, TimeoutError, OSError, ET.ParseError) as error:
            print(f'{host}: connection/response error ({type(error).__name__})')
    print('Finished. No credentials saved or calendar events changed.')


if __name__ == '__main__':
    main()
