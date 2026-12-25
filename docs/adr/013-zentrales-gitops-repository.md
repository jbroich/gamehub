# ADR 013: Zentrales GitOps-Repository

Status: Angenommen · 25.12.2026

## Kontext

Der Cluster soll neben dem GameHub weitere Projekte betreiben.

## Entscheidung

Alle Kubernetes-Manifeste liegen in einem Repository `gitops`. Projekte sind durch Namespaces, Quotas, NetworkPolicies und je ein Argo-CD-`AppProject` getrennt.

## Alternativen

Manifeste je Projekt-Repository: kein Gesamtüberblick, gemeinsame Infrastruktur ohne klaren Ort.

## Folgen

Die CI des GameHubs trägt neue Image-Digests in `gitops` ein und braucht dafür Schreibzugriff. Code- und Infrastrukturänderungen sind getrennte Pull Requests.
