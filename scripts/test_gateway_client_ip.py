#!/usr/bin/env python3
"""Isolated check of the shop gateway's real client IP handling (docs/REAL_CLIENT_IP.md).

Runs the generated gateway('shop') nginx.conf in the recipe's pinned nginx image, on throwaway Docker networks,
with an echo backend standing in for the API. Nothing leaves the host; no production host, DB or credential is used.

  python scripts/test_gateway_client_ip.py            # static checks + Docker scenarios
  python scripts/test_gateway_client_ip.py --static   # config text only (no Docker)
"""
import importlib.util
import ipaddress
import json
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile

BASE = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('publish', BASE/'scripts/showcase-publish.py')
publish = importlib.util.module_from_spec(spec); spec.loader.exec_module(publish)
NGINX = json.loads((BASE/'.homelab/release-assets/images.lock.json').read_text())['images']['nginx']['image']
ECHO = 'xri=[$http_x_real_ip] xff=[$http_x_forwarded_for] fwd=[$http_forwarded] cookie=[$http_cookie] peer=[$remote_addr]'


def static_checks():
    shop, camp = publish.gateway('shop'), publish.gateway('camp')
    assert 'set_real_ip_from 172.16.0.0/12; real_ip_header X-Real-IP; real_ip_recursive off;' in shop
    assert shop.count('set_real_ip_from') == 1, 'one trusted range only'
    assert 'X-Forwarded-For;' not in shop and 'real_ip_header X-Forwarded-For' not in shop, 'XFF chains are never parsed'
    # /api/, /__seo/ and /sitemap.xml: X-Real-IP is always overwritten, forwarding headers stay cleared.
    for location in ['location /api/ {', 'location /__seo/ {', 'location = /sitemap.xml {']:
        block = shop.split(location, 1)[1].split('}', 1)[0]
        for directive in ['proxy_set_header X-Real-IP $remote_addr;', 'proxy_set_header X-Forwarded-For "";',
                          'proxy_set_header Forwarded "";', 'proxy_set_header X-Forwarded-Proto "";']:
            assert directive in block, (location, directive)
    assert 'real_ip' not in camp and 'X-Real-IP' not in camp, 'camp gateway is unchanged'
    print('static: ok')


def docker(*args, check=True):
    p = subprocess.run(['docker', *args], capture_output=True, text=True, timeout=120)
    if check and p.returncode:
        raise RuntimeError('docker ' + ' '.join(args[:3]) + ': ' + p.stderr.strip())
    return p.stdout.strip()


def scenarios():
    tag = 'gwtest-' + secrets.token_hex(4)
    nets = {'trusted': ('172.30.250.0/24', False), 'untrusted': ('192.168.251.0/24', False), 'back': ('172.30.251.0/24', True)}
    created, containers, results = [], [], []
    with tempfile.TemporaryDirectory(prefix=tag) as tmp:
        tmp = Path(tmp)
        (tmp/'gateway.conf').write_text(publish.gateway('shop'))
        (tmp/'echo.conf').write_text('pid /tmp/nginx.pid; events {} http { access_log off; client_body_temp_path /tmp/c; proxy_temp_path /tmp/p; '
                                    'fastcgi_temp_path /tmp/f; uwsgi_temp_path /tmp/u; scgi_temp_path /tmp/s; server { listen 9090; '
                                    'location / { default_type text/plain; return 200 "' + ECHO + '"; } } }\n')
        html = tmp/'html'; html.mkdir()
        (html/'index.html').write_text('<!--#include virtual="/__seo/head" -->\n')
        for p in [tmp/'gateway.conf', tmp/'echo.conf', html/'index.html']: p.chmod(0o644)
        html.chmod(0o755)
        try:
            for name, (subnet, internal) in nets.items():
                created.append(f'{tag}-{name}')  # recorded before creation, so cleanup also covers a CLI timeout
                docker('network', 'create', *(['--internal'] if internal else []), '--subnet', subnet, f'{tag}-{name}')
            hardened = ['--read-only', '--cap-drop', 'ALL', '--user', '101:101', '--tmpfs', '/tmp:size=16m']
            containers += [f'{tag}-api', f'{tag}-gw']
            docker('run', '-d', '--name', f'{tag}-api', '--network', f'{tag}-back', '--network-alias', 'api', *hardened,
                                     '-v', f'{tmp/"echo.conf"}:/etc/nginx/nginx.conf:ro', NGINX)
            # Attach every network before nginx starts: it resolves the static upstream "api" at startup.
            docker('create', '--name', f'{tag}-gw', '--network', f'{tag}-trusted', '--ip', '172.30.250.10', *hardened,
                   '-v', f'{tmp/"gateway.conf"}:/etc/nginx/nginx.conf:ro', '-v', f'{html}:/usr/share/nginx/html:ro', NGINX)
            docker('network', 'connect', '--ip', '192.168.251.10', f'{tag}-untrusted', f'{tag}-gw')
            docker('network', 'connect', f'{tag}-back', f'{tag}-gw')
            docker('start', f'{tag}-gw')

            def call(net, ip, path, *headers):
                target = '172.30.250.10' if net == 'trusted' else '192.168.251.10'
                name = f'{tag}-c{len(containers)}'; containers.append(name)
                argv = ['run', '--rm', '--name', name, '--network', f'{tag}-{net}', '--ip', ip, '--entrypoint', 'curl', NGINX, '-s', '--retry', '20',
                        '--retry-connrefused', '--retry-delay', '1', '--max-time', '10']
                for h in headers: argv += ['-H', h]
                return docker(*argv, f'http://{target}:8080{path}')

            def case(name, net, ip, path, headers, expect_xri, extra=None):
                body = call(net, ip, path, *headers)
                ok = f'xri=[{expect_xri}]' in body and 'xff=[]' in body and 'fwd=[]' in body and (extra is None or extra in body)
                results.append({'case': name, 'ok': ok, 'body': body})
                print(('PASS ' if ok else 'FAIL ') + name + ' -> ' + body)

            T, U = '172.30.250.20', '192.168.251.20'
            spoof = ['X-Forwarded-For: 1.1.1.1, 2.2.2.2', 'Forwarded: for=1.1.1.1']
            case('trusted proxy X-Real-IP IPv4 reaches API', 'trusted', T, '/api/x', ['X-Real-IP: 203.0.113.7'], '203.0.113.7')
            case('trusted proxy X-Real-IP plus forged XFF/Forwarded', 'trusted', T, '/api/x', ['X-Real-IP: 203.0.113.7', *spoof], '203.0.113.7')
            case('trusted proxy X-Real-IP IPv6', 'trusted', T, '/api/x', ['X-Real-IP: 2001:db8::7'], '2001:db8::7')
            case('trusted proxy tailnet IPv6', 'trusted', T, '/api/x', ['X-Real-IP: fd7a:115c:a1e0::1234'], 'fd7a:115c:a1e0::1234')
            case('non-IP value ignored', 'trusted', T, '/api/x', ['X-Real-IP: unknown'], T)
            # nginx realip reads a list from a trusted peer right to left (real_ip_recursive off: the last entry, i.e. the one
            # the nearest proxy added). Visitors never reach this path because the trusted proxies overwrite X-Real-IP.
            case('list from trusted proxy: rightmost entry', 'trusted', T, '/api/x', ['X-Real-IP: 1.2.3.4, 5.6.7.8'], '5.6.7.8')
            case('list from untrusted peer ignored', 'untrusted', U, '/api/x', ['X-Real-IP: 1.2.3.4, 5.6.7.8'], U)
            case('no X-Real-IP: peer address', 'trusted', T, '/api/x', [], T)
            case('XFF alone never used', 'trusted', T, '/api/x', spoof, T)
            case('untrusted peer cannot set X-Real-IP', 'untrusted', U, '/api/x', ['X-Real-IP: 203.0.113.7', *spoof], U)
            case('untrusted peer forged IPv6', 'untrusted', U, '/api/x', ['X-Real-IP: 2001:db8::7'], U)
            case('SSI SEO subrequest carries client IP, no cookie', 'trusted', T, '/', ['X-Real-IP: 203.0.113.7', 'Cookie: s=1', *spoof], '203.0.113.7', 'cookie=[]')
            case('SSI SEO subrequest from untrusted peer', 'untrusted', U, '/', ['X-Real-IP: 203.0.113.7'], U, 'cookie=[]')
            case('sitemap carries client IP', 'trusted', T, '/sitemap.xml', ['X-Real-IP: 2001:db8::7', *spoof], '2001:db8::7')
            # Two X-Real-IP headers: only possible from a trusted proxy that appends instead of overwriting. The API must
            # still receive exactly one literal (nginx keeps one value), never a joined list.
            body = call('trusted', T, '/api/x', 'X-Real-IP: 203.0.113.7', 'X-Real-IP: 198.51.100.9')
            value = body.split('xri=[', 1)[1].split(']', 1)[0]
            try: ipaddress.ip_address(value); single = True
            except ValueError: single = False
            results.append({'case': 'duplicate X-Real-IP from trusted proxy yields one literal', 'ok': single, 'body': body})
            print(('PASS ' if single else 'FAIL ') + 'duplicate X-Real-IP -> ' + body)
            # Same check the publish step runs: config must pass nginx -t with no network.
            containers.append(f'{tag}-t')
            t = subprocess.run(['docker', 'run', '--rm', '--name', f'{tag}-t', '--network', 'none', '--read-only', '--cap-drop', 'ALL', '--user', '101:101',
                                '--tmpfs', '/tmp:size=16m', '--add-host', 'api:127.0.0.1', '-v', f'{tmp/"gateway.conf"}:/etc/nginx/nginx.conf:ro',
                                '--entrypoint', 'nginx', NGINX, '-t'], capture_output=True, text=True, timeout=120)
            results.append({'case': 'nginx -t (network none)', 'ok': t.returncode == 0, 'body': t.stderr.strip()})
            print(('PASS ' if t.returncode == 0 else 'FAIL ') + 'nginx -t')
        finally:
            # Each removal independently: one failure or timeout must not leave the rest behind.
            for argv in [('rm', '-f', c) for c in containers] + [('network', 'rm', n) for n in reversed(created)]:
                try: docker(*argv, check=False)
                except Exception as e: print('cleanup failed:', ' '.join(argv), e, file=sys.stderr)
    return results


if __name__ == '__main__':
    static_checks()
    if '--static' not in sys.argv:
        results = scenarios()
        failed = [r['case'] for r in results if not r['ok']]
        print(f'{len(results) - len(failed)}/{len(results)} scenarios passed')
        sys.exit(1 if failed else 0)
