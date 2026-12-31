# Alder Azure workload selection

Alder’s public status check must work globally. The distinct Records API is
private to two branch networks. Its legacy import job needs a guest kernel
driver and an SMB shared path. Scanned documents are individual objects.
Approvals update two related records together and record access depends on
branch authorization. Compliance owners permit storage in the primary
region only. A retained version must be usable within one hour.

## Work through these decisions

1. Draw staff and public web paths separately. Show where DNS must produce
   a private database address.
2. Choose hosts for the API and the importer. State who owns scaling, guest
   updates and failing jobs. Identify an applicable simpler alternative.
3. Place scanned objects, the importer share and database. Explain
   in-region redundancy, one-hour recovery and what a failed delete test means.
4. A permitted read succeeds from a workstation. The API’s runtime
   identity receives a denial. Identify two tests that isolate the fault.
5. Assign synthetic monthly costs using the table and keep unresolved
   costs visible. Explain which owner resolves each unresolved line.

| Line item | Cost | Allocation basis |
| --- | ---: | --- |
| Records API | 120 units | Records only |
| Import worker | 80 units | Records only |
| Shared gateway | 150 units | 60% Records, 40% Library |
| Untagged service type | 33 units | Owner to verify |

## Worked direction

Compare your drawing with the staff and public paths under **Reveal a worked lab
walkthrough** in [Session 21](https://tianchengc.github.io/platform-architecture-tutorial/sessions/21/#lab).

A private regional HTTP listener on the allowed hybrid route fits the staff
API. The global public status page can use Azure Front Door and a separate
origin. An NSG filters assigned transport flows. Chosen egress routes can
direct applicable traffic to a firewall. Resolve from the actual workload
and verify branch reachability, endpoint status and public exposure
settings separately.

Use a supported managed App Service plan for the compatible web API if
its private integration, capacity and recovery pass. Use a VM for the
necessary guest driver. Scale sets need a job and state model that
survives replacement. Azure Files suits the supported SMB interface,
while Blob suits documents and Azure SQL supports relational approvals.
Evaluate supported in-region redundancy and retain recoverable versions.
Check that the selected access tier can deliver a genuine one-hour restore.

First reproduce under the runtime’s managed identity and check its resource
permission. Independently resolve and connect to the service from the
runtime’s actual network path. For a legacy credential in Key Vault,
repeat on both allowed and denied identities without logging a secret.

The Records total is 290 units, the Library total is 60 units, and 33
units are unallocated. Ask finance and the platform owner to map the
unallocated line to its usage record and confirm a billing or ownership
rule before attributing the cost.
