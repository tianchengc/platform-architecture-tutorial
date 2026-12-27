terraform {
  required_version = ">= 1.4.0"
}

variable "public_access_override" {
  description = "Optional policy fault for this disposable local exercise."
  type        = bool
  default     = null
}

locals {
  baseline = jsondecode(file("${path.module}/cases.json")).desired
  slice = merge(local.baseline, {
    publicAccess = var.public_access_override == null ? local.baseline.publicAccess : var.public_access_override
  })
}

resource "terraform_data" "landing_zone_slice" {
  input = local.slice

  lifecycle {
    precondition {
      condition     = local.slice.publicAccess == false
      error_message = "The local private-workload model requires public access disabled."
    }
    precondition {
      condition     = local.slice.linkedNetwork == local.slice.virtualNetwork
      error_message = "The local model requires the named private DNS zone linked to the expected network."
    }
  }
}

output "modeled_scope" {
  value = terraform_data.landing_zone_slice.output.scope
}
