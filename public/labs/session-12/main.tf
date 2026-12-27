terraform {
  required_version = ">= 1.4.0"
}

variable "public_ingress" {
  description = "Whether the synthetic change proposes a public inbound endpoint."
  type        = bool
  default     = false
}

resource "terraform_data" "alder_records_intent" {
  input = {
    workload       = "alder-records-pilot"
    public_ingress = var.public_ingress
  }

  lifecycle {
    precondition {
      condition     = !var.public_ingress
      error_message = "The Alder Records pilot requires private ingress intent."
    }
  }
}

output "reviewed_intent" {
  value = terraform_data.alder_records_intent.input
}
