# Hermes on Alibaba Cloud

## WeChat connection · HC04

User follow-up: existing WeChat agent TODAY must be preserved alongside Hermes. The WeChat confirmation screen warns that continuing will remove the existing binding. Do not confirm replacement. Direct independent second connection is not verified; investigate one existing connector with explicit routing to both agents after identifying TODAY's runtime/hosting.

2026-10-31: in progress, waiting for user QR login. Installed v0.22.5 includes the native Weixin adapter; setup successfully requested an official login URL in a separate Alibaba Workbench session. Terminal QR rendering is unavailable because optional `qrcode` is missing. Browser safety policy blocked automatic opening of the QR page; user must open the terminal's displayed URL themselves and scan/confirm with WeChat. No connection success, owner access configuration or WeChat reply is claimed. Existing services were not restarted. See [HC04](../experiments/Hermes-cloud.md).

Date: 2026-10-31. Status: completed for the personal cloud web interface; physical-phone acceptance remains unverified.
Experiment: [HC01](../experiments/Hermes-cloud.md).

## Open and use

[Open Hermes](https://hermes-47-83-150-211.sslip.io/chat). Sign in with the same Nous account used during setup. The registration's settings explicitly state: “Only you. This is a personal account — sign-in is limited to you.” Nous is used for dashboard authentication; execution remains on the existing Alibaba VM and inference remains on the configured Qwen provider.

The existing gateway was already correctly supervised; the missing piece was secure remote access. Added an authenticated public origin, registered its exact callback, and deployed an enabled HTTPS reverse-proxy service. No extra VM was created; existing security-group rules already allowed ports 80 and 443. The older shared VM remains stopped.

## Observed deployment

The existing second VM is running Ubuntu 22.04 in Hong Kong (2 vCPU, 4 GiB). The older shared VM is stopped. Hermes is installed natively as the dedicated `hermes` user, separately from the previous personal-vm Docker deployment.

- Hermes reports version `0.22.5`; installed checkout revision captured in the private `services.png` evidence.
- Home: `/srv/hermes/.hermes`; workspace: `/srv/hermes/workspace`; CLI: `/srv/hermes/.local/bin/hermes`.
- Gateway: **user** systemd unit `/srv/hermes/.config/systemd/user/hermes-gateway.service`, active and enabled, `Restart=always`. `loginctl show-user hermes -p Linger` reports `Linger=yes`.
- Dashboard: **system** unit `/etc/systemd/system/hermes-dashboard.service`, active and enabled, `User=hermes`, `Restart=on-failure`, `ProtectHome=yes`, `NoNewPrivileges=yes`.
- Dashboard listens at `127.0.0.1:9119`. Initially `/api/status` reported authentication not required and no auth providers. After deployment, it reports `auth_required=true`, `auth_providers=["nous"]`, and gateway running. Public origin activates the auth gate while retaining the private backend listener.
- Model: `qwen3.8-27b`, custom provider, Alibaba Cloud DashScope compatible-mode endpoint. The configured model is not proof of a successful response.
- Config file mode is `0600`. No credential values were copied into this report.

## Operator commands

Run on the VM as root:

```sh
# Gateway uses the hermes user's systemd manager, not the system manager.
runuser -u hermes -- /srv/hermes/.local/bin/hermes gateway status
runuser -u hermes -- env XDG_RUNTIME_DIR=/run/user/998 systemctl --user status hermes-gateway --no-pager

# Dashboard uses the system manager.
systemctl status hermes-dashboard --no-pager

# HTTPS frontend also starts at boot and restarts on failure.
systemctl status hermes-web --no-pager
```

The UID above is specific to this observed installation. Check `id -u hermes` before using it on another machine. Keep secrets, raw configuration, raw service environments, and conversation logs out of shared reports.

## Verification and limits

Real CLI/model reply passed using the existing configured model, with an exact synthetic marker. Controlled gateway and dashboard restarts passed; gateway PID changed and config/memory hashes were unchanged. The VM has not been rebooted during this work.

- Public HTTPS certificate issued successfully by Let's Encrypt; TLS verified from the Mac and browser.
- Independent unauthenticated requests: status 200 with auth required; `/api/config` 401 and `/api/auth/me` 401.
- Browser automatically completed the configured OAuth login using the user's existing Portal session; the native dashboard showed the user logged in through Nous and Gateway Running.
- Actual browser message returned `WEB-CLOUD-READY` from qwen3.8-27b. Reload retained authentication and the same conversation/reply.
- 390×844 browser layout displayed navigation, chat input and the model reply. Native terminal UI has small text; physical phone keyboard/touch behavior has not been tested. No separate desktop application was installed.
- Both existing Hermes services and the new web service are enabled at boot. No high-availability guarantee, in-flight crash recovery test, long-duration soak, or physical-device acceptance is claimed.
- Metrics-sharing prompt was declined. No new external service integrations or message deliveries were enabled.

The user asked the agent to choose the setup. Chosen route: native web dashboard with Nous Portal sign-in behind HTTPS. Proposed hostname: `hermes-47-83-150-211.sslip.io`, verified resolving to this VM. It depends on the current public IP; update it if the VM's public IP changes.

Official Caddy 2.11.7 binary is installed at `/opt/hermes-web/caddy`; validated configuration is in `/etc/hermes-web/`; enabled service is `/etc/systemd/system/hermes-web.service`. Certificate data is held privately by systemd's `StateDirectory=hermes-web`, with automatic renewal. Source copies are in `scripts/hermes-cloud/`.

Active auth/public-origin drop-in: `/etc/systemd/system/hermes-dashboard.service.d/public.conf`. Its public OAuth client ID is deployment-specific and deliberately omitted from the source template. No secret tokens were copied out of the browser or host.

The user completed Nous sign-in and explicitly approved dashboard registration, public activation and certificate issuance/terms. Current upstream guidance recommends OAuth for a public dashboard; password authentication is documented for trusted networks. Reference checked 2026-10-31: [Hermes dashboard documentation](https://hermes-agent.nousresearch.com/docs/user-guide/features/web-dashboard).

Evidence: ignored `docs/delivery/evidence/hermes-cloud/web-chat.png`, `phone-layout.png`, registration screenshots, and private checks in `/srv/hermes/deployment-checks` on the VM. This does not close the wider multi-user, real-connection or Luckin product acceptance.

## Rollback

Stop external access with `systemctl disable --now hermes-web`; the existing loopback dashboard and gateway can remain running. Retain the public-origin auth gate unless intentionally reverting the deployment. Do not expose port 9119, remove authentication while the HTTPS proxy is running, or delete the Hermes home/state to roll back access.

## iCloud Calendar preparation · 2026-10-31

Status: configured, **authentication rejected; not connected**. See [HC03](../experiments/Hermes-cloud.md#hc03--personal-icloud-calendar-connection).

After the user saved credentials privately and explicitly requested activation, Hermes MCP discovery exited 0 and exposed all six calendar tools. Authenticated `list_calendars` calls returned credential rejection on both the global and China mainland endpoints; no event query could proceed. The entry is disabled pending authentication diagnosis. Dashboard, HTTPS frontend and gateway remain active; no services were restarted, events changed or model calls made. Activation approval persists. Earlier preparation details follow.

User-cloned connector revision `4f8cd31f3abe8bef573fe97dde6aba6f7c5b69f5` is retained at `/srv/hermes/icloud-calendar-mcp`. Locked dependencies were installed with `uv sync --frozen --no-install-project --no-dev`; the connector application subsequently ran for tool discovery and the failed authentication probes described above. A disabled `icloud_calendar` entry is staged in the existing config, using its local Python interpreter, module `icloud_calendar_mcp.server`, source `PYTHONPATH`, explicit `https://caldav.icloud.com`, credential references, and timezone `Asia/Shanghai`. Other config values are preserved; an owner-only timestamped config backup exists. No service restart or new listener was introduced.

Both iCloud credential keys were absent on inspection. `/srv/hermes/save-icloud-credentials.py` prompts for email and app-specific password with echo disabled and writes `.hermes/.env` atomically as `0600`, preserving unrelated entries. It does not connect or activate access. An equivalent maintained helper is [in this repository](../../scripts/hermes-cloud/save-icloud-credentials.py).

Remaining: user privately enters existing credentials; confirms running the community connector and enabling calendar access; activate the entry; test tool discovery and authenticated read-only calls; reload/restart the relevant Hermes processes and verify health. No real calendar events have been read or changed. No model calls were made for this preparation.

Independent authentication follow-up: direct curl PROPFIND over verified HTTPS/IPv4 returned HTTP 401 from both Apple endpoints, bypassing Hermes, MCP and Python CalDAV. No redirects or principal discovery. The connector is therefore not the sole cause; account/credential versus server-specific rejection is still unresolved. A hidden-input, no-storage [Mac comparison script](../../scripts/hermes-cloud/check-icloud-auth.py) is prepared and syntax checked; its live result requires the user to enter the same existing credentials privately on the Mac.

Mac comparison supplied by user (22:24 screenshot): both endpoints also returned HTTP 401. No successful authenticated access yet. Next: verify the same account's existing events on iCloud Calendar web, then inspect whether a primary iCloud Mail address exists; do not infer unsupported integration from the 401s or change the account's primary identity without explicit user action.


### HC03 continuation · User credential handoff prepared

2026-10-31: resumed the requested cloud CalDAV completion path. The existing Workbench connection was restored and the owner-only credential helper is waiting for hidden email/password entry. Apple Account and iCloud Calendar tabs are signed out; Chrome Apple sign-in remained blank after one reload. User must verify the account and create/enter one fresh app-specific password directly (Safari may be used). No fresh authentication test has run; connection and all read/write/offline acceptance gates remain unverified. Preserve the existing disabled connector until authentication succeeds. Bounded identifier tests and stop conditions are in the [experiment record](../experiments/Hermes-cloud.md#hc03-next-attempt--one-fresh-password-verified-same-account-identifiers).


### HC03 latest result · Fresh password rejected, 2026-10-31

Status: **blocked on Apple authentication**. User confirmed a fresh app-specific password and no known existing icloud.com address. After successful private credential save, a direct TLS-verified server PROPFIND returned HTTP 401 from both global and China CalDAV endpoints. No verified alternate email is available; bounded retries stopped. Connector remains disabled; no calendar data retrieved, events changed, services restarted or model calls made. Earlier Mac rejection used the previous credential attempt, not this fresh password. Full completion remains unverified.

#### Sanitized Apple Support case draft (not sent)

> I am trying to access my own iCloud Calendar from a third-party CalDAV client. My Apple Account has a primary phone number and a linked Outlook email shown in Sign-In & Security. I do not know of an existing primary iCloud Mail address on this account.
>
> On 31 October 2026, I generated a fresh app-specific password under this account and entered it privately. A direct HTTPS CalDAV PROPFIND using the linked email and that password returned HTTP 401 from both https://caldav.icloud.com/ and https://caldav.icloud.com.cn/. Certificate verification was enabled; proxies and redirects were disabled. The request asked only for current-user-principal. Earlier attempts also returned 401 from an independent Mac client, using the earlier password attempt.
>
> Please confirm which existing account identifier is supported for CalDAV on this phone-primary account, whether third-party Calendar access is available for this account/region, and whether an account-side restriction or provisioning issue could explain the rejection. Is an iCloud Mail address required for this account's CalDAV access? I have not changed the primary account identifier or activated a new mail address to troubleshoot.
>
> I can verify account ownership directly through your secure support process. I will not provide my Apple Account password or app-specific password in this case.

Only add a successful iCloud Calendar web sign-in or event-visibility claim after verifying it directly. Do not attach raw environment files, authorization headers, private calendar URLs, passwords, or terminal history containing secrets.
