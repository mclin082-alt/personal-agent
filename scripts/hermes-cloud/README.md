# Personal Hermes HTTPS access

Deployment-specific source for the existing second Alibaba VM. See [delivery and operator commands](../../docs/delivery/hermes-cloud.md), [experiment](../../docs/experiments/Hermes-cloud.md), and [ADR 0007](../../docs/decisions/0007-personal-hermes-cloud-access.md).

- `Caddyfile`: exact public hostname, Let's Encrypt issuer, loopback upstream, and security headers.
- `hermes-web.service`: restricted HTTPS process, boot startup and failure restart, persistent certificate data.
- `dashboard-public.conf.pending`: public-origin template. Configure a registered owner-only OAuth provider before enabling this origin. The actual deployed drop-in also sets the deployment-specific public OAuth client ID; no tokens or private keys belong in this source tree.

The server's existing dashboard remains on loopback port 9119. Never activate this proxy against an unauthenticated backend. Source files are not a generic installer; confirm the hostname, executable paths, installed Hermes version and authentication state before reusing them.

The chosen wildcard DNS hostname follows the VM's current public IP. A changed public IP requires updating the hostname, Caddy, dashboard public origin and OAuth callback together. The existing shared VM and previous Docker applications were preserved.
