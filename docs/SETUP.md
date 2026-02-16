# Gitops galaxy

## Project structure
.
├── README.md
├── argocd
│   ├── applications
│   │   ├── myapp-application.yaml
│   │   └── postgresql-application.yaml
│   ├── image-updater
│   │   ├── install.yaml
│   │   └── rbac.yaml
│   ├── install
│   │   └── argocd-install.yaml
│   └── projects
│       └── gitops-project.yaml
├── backend
│   ├── Dockerfile
│   ├── package.json
│   └── server.js
├── cicd
│   └── Jenkinsfile
├── database
│   ├── postgresql-values.yaml
│   └── test-job.yaml
├── docs
│   ├── ARGOCD.md
│   ├── HELM.md
│   ├── SETUP.md
│   └── TROUBLESHOOTING.md
├── frontend
│   ├── Dockerfile
│   ├── index.html
│   └── nginx-web.conf
├── helm-charts
│   └── myapp
│       ├── Chart.yaml
│       ├── templates
│       ├── values-dev.yaml
│       ├── values-prod.yaml
│       └── values.yaml
├── k8s-infra
│   ├── namespaces.yaml
│   ├── rbac
│   │   ├── argocd-rbac.yaml
│   │   └── jenkins-rbac.yaml
│   └── resource-quotas.yaml
└── manifests
    ├── dev
    └── prod

## Phase 1 (Helm)

### Helm Chart:

- Chart.yaml - Helm chart metadata (Defines your Helm chart package name, version, description. Like package.json for npm)
- values.yaml - Default configuration (The "settings file" for Helm chart. Change values here instead of editing YAML files directly.)
- values-dev.yaml - Development overrides
- values-prod.yaml - Production overrides

#### Templates (8 files) - Kubernetes manifests with Helm templating

- _helpers.tpl - Reusable template snippets: define once, use everywhere
- namespace.yaml - Creates the namespace dynamically. Helm will replace it with actual values from values.yaml
- backend-deployment.yaml - Old backend-deployment.yaml but templated. Helm fills in the blanks from values.yaml
- backend-service.yaml - ClusterIP service for backend, templated
- frontend-deployment.yaml - Frontend deployment, templated with 2 replicas (configurable)
- frontend-service.yaml - ClusterIP service for frontend
- ingress.yaml - Ingress that routes traffic. Host and paths are configurable via values.yaml.
Dev: myapp-dev.local
Prod: myapp.production.com
Same template, different values
- configmap.yaml - Application configuration (non-sensitive). Converted from values.yaml to ConfigMap

### Database:

- postgresql-values.yaml - PostgreSQL Helm configuration
- test-job.yaml - Database connection test

### Infrastructure:

- namespaces.yaml - app-space, app-dev, argocd namespaces (Creates isolated environments. Production and dev apps can't interfere with each other)
- resource-quotas.yaml - Prevents one namespace from consuming all cluster resources

### Creating new Minikube Cluster

- minikube start --memory 8192 --cpus 4 --profile gitops-galaxy
- kubectl cluster-info
- kubectl config current-context
- minikube addons enable ingress -p gitops-galaxy
- minikube addons enable metrics-server -p gitops-galaxy
- minikube stop -p gitops-galaxy (delete)

### Installations
- helm version
- brew install helm

### Apply
- kubectl apply -f k8s-infra/namespaces.yaml
- kubectl apply -f k8s-infra/resource-quotas.yaml
- kubectl get namespaces

## Phase 2 (ArgoCD) 

### Create namespace and installation
1. kubectl create namespace argocd
2. kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml
3. kubectl wait --for=condition=available --timeout=300s \
  deployment/argocd-server -n argocd 
4. kubectl get pods -n argocd

### Access ArgoCD UI
1. kubectl port-forward svc/argocd-server -n argocd 8082:443
2. https://localhost:8082
3. kubectl -n argocd get secret argocd-initial-admin-secret \
  -o jsonpath="{.data.password}" | base64 -d && echo
4.  username: admin, pw: from cmd


### Files overview

- gitops-project.yaml - ArgoCD AppProject definition
- myapp-application.yaml - ArgoCD Application for backend + frontend
- postgresql-application.yaml - ArgoCD Application for PostgreSQL database
- install.yaml - Installation guide for ArgoCD Image Updater
- rbac.yaml - RBAC permissions for Image Updater
- argocd-rbac.yaml - Kubernetes RBAC for ArgoCD to manage cluster resources

## Phase 3 - CI/CD

- jenkins-rbac.yaml - RBAC for Jenkins
- Jenkinsfile - Jenkins pipeline

### Changes

#### New RBAC

- Jenkins doesn't deploy anymore (ArgoCD does)
- Jenkins only needs to verify deployments
- Much more secure!

#### Principle of Least Privilege
- Old: Jenkins could delete entire cluster
- New: Jenkins can only read status


#### Old pipeline

- kubectl apply -f k8s-app/
- Direct cluster access
- No audit trail
- Hard to rollback

#### New pipeline

- git push manifests/
- No cluster access needed
- Full git history
- Easy (git revert)

## CMDS 

### Part 1: Cluster setup
 
 Create cluster with sufficient resources
 - minikube start --memory 8192 --cpus 4 --profile gitops-galaxy

 Verify you're on the new cluster
- kubectl config current-context

 Should show: gitops-galaxy

 Enable required addons
- minikube addons enable ingress -p gitops-galaxy
- minikube addons enable metrics-server -p gitops-galaxy

### Part 2: Infrastructure

#### Create Namespaces and Resource Quotas

 Navigate to your project directory
- cd ~/gitops-galaxy

Create namespaces
- kubectl apply -f k8s-infra/namespaces.yaml

Apply resource quotas
- kubectl apply -f k8s-infra/resource-quotas.yaml

Verify
- kubectl get namespaces
- kubectl get resourcequota -A

### Part 3: PostgreSQL Database

#### Install PostgreSQL via Helm

Add Bitnami Helm repository
- helm repo add bitnami https://charts.bitnami.com/bitnami
- helm repo update

Install PostgreSQL
- helm install postgresql bitnami/postgresql \
  -f database/postgresql-values.yaml \
  -n app-space

Wait for PostgreSQL to be ready (may take 2-3 minutes)
- kubectl wait --for=condition=ready pod -l app.kubernetes.io/name=postgresql -n app-space --timeout=300s

Check status
- kubectl get pods -n app-space

#### Test PostgreSQL Connection

Run test job
- kubectl apply -f database/test-job.yaml

Wait for job to complete
- kubectl wait --for=condition=complete job/postgresql-test-job -n app-space --timeout=120s

View test results
- kubectl logs job/postgresql-test-job -n app-space

Should see:
✅ PostgreSQL test completed successfully!

Cleanup test job
- kubectl delete job postgresql-test-job -n app-space

### Part 4: ArgoCD Installation

#### Install ArgoCD

Create ArgoCD namespace
- kubectl create namespace argocd

Install ArgoCD
- kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml

Wait for ArgoCD to be ready (may take 3-5 minutes)
- kubectl wait --for=condition=available --timeout=300s deployment/argocd-server -n argocd

Check all ArgoCD pods are running
- kubectl get pods -n argocd

#### Access ArgoCD UI

Get admin password
- kubectl -n argocd get secret argocd-initial-admin-secret \
  -o jsonpath="{.data.password}" | base64 -d && echo

Save this password

Port-forward to access UI (in a new terminal tab)
- kubectl port-forward svc/argocd-server -n argocd 8080:443

 - Open browser: https://localhost:8080
 - Username: admin
 - Password: (from command above)


 #### Apply ArgoCD RBAC
 - kubectl apply -f k8s-infra/rbac/argocd-rbac.yaml


 ### Test Helm Chart

 Install application manually (to test Helm chart works)
- helm install myapp ./helm-charts/myapp -n app-space

 Wait for pods to be ready
- kubectl wait --for=condition=ready pod -l app=backend -n app-space --timeout=180s
- kubectl wait --for=condition=ready pod -l app=frontend -n app-space --timeout=180s

Check status
- kubectl get pods -n app-space
- kubectl get svc -n app-space
- kubectl get ingress -n app-space

### Access Application

Get Minikube IP
- minikube ip -p gitops-galaxy

Add to /etc/hosts
- echo "$(minikube ip -p gitops-galaxy) myapp.local" | sudo tee -a /etc/hosts

Test in browser
- open http://myapp.local

OR test with curl
- curl http://myapp.local

#### Uninstall Helm Chart (We'll use ArgoCD instead)

- helm uninstall myapp -n app-space

Verify pods are gone
- kubectl get pods -n app-space

### Part 6: ArgoCD Applications

#### Generate initial manifests

Generate production manifests
- helm template myapp ./helm-charts/myapp \
  --namespace app-space \
  --output-dir ./manifests/prod-temp

Move to correct location
- mkdir -p manifests/prod
cp -r ./manifests/prod-temp/myapp/templates/* manifests/prod/
rm -rf ./manifests/prod-temp

Generate development manifests
- helm template myapp-dev ./helm-charts/myapp \
  --namespace app-dev \
  --values helm-charts/myapp/values-dev.yaml \
  --output-dir ./manifests/dev-temp

- mkdir -p manifests/dev
cp -r ./manifests/dev-temp/myapp/templates/* manifests/dev/
rm -rf ./manifests/dev-temp

Commit manifests to Git
git add manifests/
git commit -m "chore: add initial manifests"
git push

Create ArgoCD Project

- kubectl apply -f argocd/projects/gitops-project.yaml

Verify
- kubectl get appproject -n argocd
- argocd proj get gitops-project

Create ArgoCD Application for MyApp

- kubectl apply -f argocd/applications/myapp-application.yaml

Wait for sync (may take 1-3 minutes)
- sleep 60

Check status
- argocd app get myapp-production

Should show:
Sync Status:   Synced
Health Status: Healthy


### Part 7: ArgoCD Image Updater (Optional but Recommended)

#### Install Image Updater

- kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj-labs/argocd-image-updater/v0.15.0/manifests/install.yaml

Wait for ready
- kubectl wait --for=condition=available --timeout=180s deployment/argocd-image-updater -n argocd

#### Create Git Credentials for Image Updater

##### First, get Gitea token:
- Login to https://gitea.kood.tech
- Settings → Applications → Generate New Token
- Name: argocd-image-updater
- Scopes: repo (all)
- Copy the token

Create secret with your token
- kubectl create secret generic git-creds \
  --from-literal=username=raimondvaikene \
  --from-literal=password=<YOUR_GITEA_TOKEN> \
  -n argocd

#### Create ArgoCD User for Image Updater

Add image-updater account to ArgoCD
- kubectl patch configmap argocd-cm -n argocd --type merge -p '{"data":{"accounts.image-updater":"apiKey, login"}}'

Get admin password
- ARGOCD_PASSWORD=$(kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath="{.data.password}" | base64 -d)

Login
- argocd login localhost:8080 --username admin --password $ARGOCD_PASSWORD --insecure

Generate token for image-updater
- argocd account generate-token --account image-updater --id image-updater

SAVE THIS TOKEN!

Create secret with token
- kubectl create secret generic argocd-image-updater-secret \
  --from-literal=argocd.token=<TOKEN_FROM_ABOVE> \
  -n argocd

 #### Apply Image Updater RBAC
  - kubectl apply -f argocd/image-updater/rbac.yaml

Verify Image Updater is working
- kubectl logs -n argocd deployment/argocd-image-updater --tail=50


### Part 8: CI/CD Pipeline (Jenkins)

#### Create Jenkins Credentials in Gitea

- Go to: https://gitea.kood.tech
- Settings → Applications → Generate New Token
- Name: jenkins-gitops
- Scopes: repo (all)
- Copy the token - you'll need it in Jenkins

#### Configure Jenkins Pipeline

-  Access Jenkins UI (from old cluster or new one)
- New Item → Pipeline
- Name: gitops-galaxy
- Pipeline script from SCM
- SCM: Git
- Repository: https://gitea.kood.tech/raimondvaikene/gitops-galaxy.git
- Credentials: Add → gitea-creds (username + token from step 20)
- Branch: */main
- Script Path: cicd/Jenkinsfile
- Save

#### Add Docker Hub credentials:
- Credentials → Add
- ID: dockerhub-creds
- Username: raimondvaikene
- Password: <docker-hub-token>