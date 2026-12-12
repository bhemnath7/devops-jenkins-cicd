# DevOps Jenkins CI/CD

A small, dependency-free Node.js HTTP service used to demonstrate an end-to-end Jenkins and Docker pipeline. Jenkins checks out this repository, builds separate test and runtime images, runs the automated tests, and replaces the deployed container only after the tests pass.

## Architecture

```mermaid
flowchart LR
    Dev[Developer pushes a change] --> GH[GitHub repository]
    GH -->|SCM polling every 5 minutes| Jenkins[Jenkins Pipeline]
    GH -.->|Optional webhook when Jenkins is publicly reachable| Jenkins
    Jenkins --> Checkout[Checkout]
    Checkout --> Build[Build test and runtime Docker images]
    Build --> Test[Run automated tests]
    Test -->|Only when tests pass| Deploy[Replace application container]
    Deploy --> App[HTTP service on localhost:3000]
```

Jenkins runs locally in Docker and uses the Docker Desktop engine through the mounted Docker socket. Its web interface is bound to `127.0.0.1:8080`; the deployed application is bound to `127.0.0.1:3000`.

## Technology

- Jenkins LTS with the Pipeline, Git, and GitHub plugins
- Docker Desktop and Docker Compose
- Node.js 24 using only built-in modules; no application packages to install
- Node's built-in test runner (`node --test`)

## Prerequisites

- Windows 11 with Docker Desktop installed and running in **Linux containers** mode (WSL 2 backend recommended)
- Git and a GitHub account
- Node.js 24 for running tests directly on Windows (optional; tests also run in Docker)
- Internet access for the initial Jenkins, Jenkins plugin, Node, and GitHub downloads

Check Docker before starting:

```powershell
docker info
docker compose version
```

If `docker info` cannot connect to the engine, start Docker Desktop and wait for it to finish starting before continuing.

## Start Jenkins

From the project directory in PowerShell:

```powershell
docker compose up --build -d
docker compose ps
```

The first build downloads the Jenkins and Docker CLI base images and installs the Jenkins Pipeline, Git, and GitHub plugins. To check that the Jenkins container can reach the Docker engine:

```powershell
docker exec devops-jenkins docker version
```

Retrieve the one-time Jenkins administrator password:

```powershell
docker exec devops-jenkins cat /var/jenkins_home/secrets/initialAdminPassword
```

Open [http://localhost:8080](http://localhost:8080), enter the password, and finish the Jenkins setup wizard by creating an administrator account. The named `jenkins_home` volume preserves Jenkins configuration and build history when the container is restarted.

### Docker access and local security

The Jenkins container mounts `/var/run/docker.sock` so pipeline steps can build images and start containers with the Docker Desktop engine. It runs as root inside the container to avoid Docker socket permission mismatches across Windows and Docker Desktop versions. Access to the Docker socket is effectively host-level control: this setup is intended only for a trusted, local demonstration. Jenkins is bound to loopback and should not be exposed to the internet or an untrusted network.

If port 8080 is already occupied, choose another local port when starting Jenkins:

```powershell
$env:JENKINS_HTTP_PORT = "8081"
docker compose up --build -d
```

Then open `http://localhost:8081`.

## GitHub integration

Create a **new** GitHub repository named `devops-jenkins-cicd`. Decide whether it should be public or private; this project does not create a repository or push code on your behalf.

To publish from PowerShell after you have reviewed the files and chosen the repository visibility:

```powershell
git init -b main
git add .
git commit -m "Add Jenkins Docker CI/CD demonstration"
gh repo create devops-jenkins-cicd --source . --remote origin
git push -u origin main
```

GitHub CLI will prompt for public or private visibility if it is not supplied. Add no secrets to the repository. For a private repository, create a Jenkins credential in **Manage Jenkins → Credentials** and select it in the pipeline job; do not put a token in the `Jenkinsfile`, Compose file, or Git URL.

### Create the Jenkins pipeline job

1. In Jenkins, select **New Item**, enter `devops-jenkins-cicd`, select **Pipeline**, and choose **OK**.
2. Under **Pipeline**, choose **Pipeline script from SCM**, select **Git**, and enter the new repository's HTTPS clone URL.
3. If the repository is private, select the Jenkins credential you created. Set the branch to `*/main` and the script path to `Jenkinsfile`.
4. Save the job and select **Build Now** for the first run.

The `Jenkinsfile` polls the configured GitHub branch approximately every five minutes. Jenkins must remain running, and the repository must be reachable from the Jenkins container. This polling fallback works without a public endpoint and is the trigger to use for a local Windows installation.

The pipeline also declares a GitHub push trigger. To use it, configure the GitHub repository webhook at **Settings → Webhooks** with payload URL `https://<your-public-jenkins-host>/github-webhook/` and content type `application/json`. GitHub must be able to reach that HTTPS endpoint. A Jenkins instance bound to localhost is **not** publicly reachable; do not expose this local, demo-configured Jenkins instance to the internet just to enable webhooks.

## Pipeline stages

The declarative `Jenkinsfile` contains these stages:

1. **Checkout** — checks out the revision configured for the Jenkins job.
2. **Build** — builds a runtime image and a separate test image from the same commit.
3. **Test** — runs `npm test` inside the test image. A failing test stops the pipeline before deployment.
4. **Deploy** — removes the prior named application container, starts the new image on `localhost:3000`, and checks its health endpoint. Re-running a successful deployment replaces the same container rather than creating duplicates.

Concurrent builds are disabled to prevent deployment races. The image tag is the Jenkins build number, and the container name is stable across successful runs.

## Run and verify the application

Run the unit tests directly on Windows without installing packages:

```powershell
npm test
```

To build and run the application image independently of Jenkins:

```powershell
docker build --target runtime --tag devops-jenkins-cicd:local .
docker run --detach --name devops-jenkins-cicd-manual --publish 127.0.0.1:3000:3000 devops-jenkins-cicd:local
curl.exe --fail --show-error http://localhost:3000/health
curl.exe --fail --show-error http://localhost:3000/
docker rm --force devops-jenkins-cicd-manual
```

After a successful Jenkins build, check the deployed service:

```powershell
curl.exe --fail --show-error http://localhost:3000/health
curl.exe --fail --show-error http://localhost:3000/
docker ps --filter "name=devops-jenkins-cicd"
```

The health endpoint returns `{"status":"ok"}`. The root endpoint returns the service name and a short description. Make a change, commit and push it to the configured branch, then check the Jenkins job: the SCM poll should discover the change within about five minutes. A manual **Build Now** is also available.

Stop Jenkins without deleting its saved configuration:

```powershell
docker compose down
```

Start it again with `docker compose up -d`. The deployed application container is managed separately by the pipeline and continues running until replaced or explicitly removed.

## Verification status

Verified locally:

- All three application tests pass on Windows and inside the Docker test image.
- Both Docker image targets build; a runtime container starts and responds on `/` and `/health`.
- Docker Compose configuration validates, and the Jenkins controller image builds with the required plugins.
- Jenkins serves its first-run setup page on localhost; the controller's Docker CLI, Buildx plugin, and mounted engine connection respond successfully.

The Jenkins pipeline itself and an automatic GitHub-triggered run still require the one-time Jenkins administrator setup, a GitHub repository, and the Pipeline job configuration described above. No GitHub repository was created and no code was pushed.

## Screenshots

No screenshots are included yet. After the first successful local run, capture the Jenkins job's green stage view and the application response at `http://localhost:3000/health`, then add the images to a `screenshots/` directory and link them here.

## Interview review

1. **What is Jenkins, and how is it used in CI/CD?** Jenkins is an automation server that runs repeatable jobs such as compiling, testing, and deploying software in response to configured triggers.
2. **What is a Jenkinsfile?** A `Jenkinsfile` is a text file in the source repository that defines a Jenkins Pipeline as code.
3. **How do you create and configure Jenkins pipelines?** Install the needed Jenkins plugins, create a Pipeline job that loads a `Jenkinsfile` from source control, configure repository credentials if needed, and set up a push trigger or SCM polling.
4. **What are common pipeline stages?** Checkout, build, test, package, and deploy. This assignment demonstrates checkout, image build, automated tests, and deployment.
5. **Declarative versus scripted pipelines?** Declarative pipelines use a structured `pipeline {}` syntax with defined sections such as `agent`, `stages`, and `post`. Scripted pipelines use Groovy code inside `node {}` and allow more procedural control, but require more code and structure to maintain.
jenkins working