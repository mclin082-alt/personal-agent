# ADR 0007 · Personal Hermes cloud access

Date: 2026-10-31. Status: accepted for the existing single-user VM only.

The user requested continuous Hermes operation on the existing second Alibaba VM with a usable Mac/phone interface. Inspection found native Hermes already supervised by an enabled user gateway service and an enabled system dashboard service. The dashboard's loopback-only binding prevented remote access.

Use the existing native dashboard, an owner-only Nous Portal OAuth registration, and a Caddy HTTPS reverse proxy with systemd supervision and certificate renewal. Keep the dashboard backend bound to loopback and activate its auth gate with the exact public origin. Keep Qwen and the VM as the inference provider and execution host. This avoids replacing the working installation or building another chat application for this personal deployment.

The user completed sign-in and approved activation. Actual web/model chat, anonymous private-endpoint rejection, controlled service restart and retained state passed. Phone-sized layout was inspected; physical phone use and full VM reboot were not tested. The hostname depends on the VM's current public IP and a public wildcard-DNS service.

This decision does not supersede the wider platform ADRs or adopt Hermes for multi-user production. Evidence and rollback: [deployment record](../delivery/hermes-cloud.md), [experiment](../experiments/Hermes-cloud.md).
