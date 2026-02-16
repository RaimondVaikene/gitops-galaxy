# GitOps Galaxy 🌌

Modern GitOps-based deployment pipeline using Helm, ArgoCD, and Kubernetes.

## Project Overview

This project demonstrates a production-grade GitOps workflow featuring:
- **Helm Charts** for application packaging and deployment
- **ArgoCD** for declarative GitOps continuous delivery
- **PostgreSQL** database deployed via Helm
- **Automated image updates** via ArgoCD Image Updater
- **Multi-environment support** (dev/prod)

## Architecture

```
┌─────────────┐      ┌──────────────┐      ┌─────────────────┐
│   Jenkins   │─────>│  Git Repo    │<─────│    ArgoCD       │
│  (CI/Build) │      │  (manifests) │      │ (CD/Deployment) │
└─────────────┘      └──────────────┘      └─────────────────┘
                                                      │
                                                      v
                                            ┌─────────────────┐
                                            │   Kubernetes    │
                                            │    Cluster      │
                                            └─────────────────┘
```

## Components

- **Backend**: Node.js API connected to PostgreSQL
- **Frontend**: Nginx serving static content
- **Database**: PostgreSQL 15 with persistent storage
- **CI/CD**: Jenkins → Git → ArgoCD → Kubernetes

## Quick Start

### Prerequisites
```bash
# Minikube with sufficient resources
minikube start --memory 8192 --cpus 4 --profile gitops-galaxy

# Helm 3
helm version

# kubectl
kubectl version
```

### 1. Deploy Infrastructure
```bash
# Create namespaces and resource quotas
kubectl apply -f k8s-infra/

# Install NGINX Ingress Controller
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/main/deploy/static/provider/cloud/deploy.yaml
```

### 2. Deploy PostgreSQL
```bash
# Add Bitnami Helm repo
helm repo add bitnami https://charts.bitnami.com/bitnami
helm repo update

# Install PostgreSQL
helm install postgresql bitnami/postgresql \
  -f database/postgresql-values.yaml \
  -n app-space
```

### 3. Test Database
```bash
# Run database test job
kubectl apply -f database/test-job.yaml

# Check logs
kubectl logs -f job/postgresql-test-job -n app-space
```

### 4. Deploy Application with Helm
```bash
# Development environment
helm install myapp-dev ./helm-charts/myapp \
  -f helm-charts/myapp/values-dev.yaml \
  -n app-dev \
  --create-namespace

# Production environment
helm install myapp ./helm-charts/myapp \
  -n app-space
```

### 5. Install ArgoCD
```bash
# Install ArgoCD
kubectl create namespace argocd
kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml

# Wait for ArgoCD to be ready
kubectl wait --for=condition=available --timeout=300s deployment/argocd-server -n argocd

# Get initial admin password
kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath="{.data.password}" | base64 -d

# Port-forward to access UI
kubectl port-forward svc/argocd-server -n argocd 8080:443
# Access at: https://localhost:8080
```

## Directory Structure

```
gitops-galaxy/
├── helm-charts/myapp/     # Custom Helm chart
├── argocd/                # ArgoCD configurations
├── database/              # PostgreSQL configs
├── cicd/                  # CI/CD pipeline
├── k8s-infra/             # Infrastructure configs
├── manifests/             # Generated manifests (ArgoCD watches)
└── docs/                  # Documentation
```

## Documentation

- [Setup Guide](docs/SETUP.md) - Detailed installation instructions
- [Helm Guide](docs/HELM.md) - Helm chart usage and customization
- [ArgoCD Guide](docs/ARGOCD.md) - GitOps workflow with ArgoCD
- [Troubleshooting](docs/TROUBLESHOOTING.md) - Common issues and solutions

## Access Applications

```bash
# Get Minikube IP
minikube ip

# Add to /etc/hosts
echo "$(minikube ip) myapp.local myapp-dev.local" | sudo tee -a /etc/hosts

# Access applications
open http://myapp.local        # Production
open http://myapp-dev.local    # Development
```

## Key Features

✅ **GitOps Workflow** - All changes via Git commits  
✅ **Multi-Environment** - Separate dev/prod configs  
✅ **Automatic Sync** - ArgoCD keeps cluster in sync with Git  
✅ **Rollback Support** - Easy rollback to previous versions  
✅ **Image Updates** - Automated container image updates  
✅ **Resource Management** - Quotas prevent resource exhaustion  

## Technologies

- **Kubernetes** - Container orchestration
- **Helm** - Package manager for Kubernetes
- **ArgoCD** - GitOps continuous delivery
- **PostgreSQL** - Relational database
- **Jenkins** - CI/CD automation
- **Docker** - Containerization

