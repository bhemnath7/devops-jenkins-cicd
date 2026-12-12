# DevOps Jenkins CI/CD

## Project overview

This project demonstrates a working, locally hosted CI/CD pipeline for a lightweight Node.js HTTP application. Jenkins checks out the public GitHub repository, builds Docker images, runs the automated test suite, and deploys the application in a Docker container.

**GitHub repository:** [bhemnath7/devops-jenkins-cicd](https://github.com/bhemnath7/devops-jenkins-cicd)

Jenkins and the deployed application run locally using Docker Desktop. Jenkins checks the repository for commits on a schedule; a public Jenkins endpoint or GitHub webhook is not required.

## Objectives

- Automate source checkout, Docker image builds, application tests, and deployment.
- Run the same application tests locally and in the Docker-based Jenkins pipeline.
- Trigger pipeline builds automatically when SCM polling detects a repository change.
- Keep Jenkins and the deployed application accessible on the local machine without a paid cloud service.

## Technology stack

| Technology | Purpose |
| --- | --- |
| Jenkins LTS | Runs the declarative pipeline and polls the GitHub repository. |
| Docker Desktop and Docker Compose | Run Jenkins, build application images, and run the deployed application. |
| Node.js 24 | Runs the application and its built-in automated test runner. |
| Git and GitHub | Store the source code and provide the repository Jenkins monitors. |

The application uses Node.js built-in modules; no application packages need to be installed.

## Architecture

```mermaid
flowchart LR
    Dev[Developer pushes a commit] --> GH[GitHub repository]
    Jenkins[Jenkins on Windows via Docker Desktop] -->|SCM polling every 5 minutes| GH
    GH -->|New commit discovered| Checkout[Checkout]
    Checkout --> Build[Build runtime and test images]
    Build --> Test[Run automated tests in Docker]
    Test -->|Tests pass| Deploy[Deploy application container]
    Deploy --> Docker[Docker Desktop engine]
    Docker --> App[Application at localhost:3000]
    User[Local browser or client] -->|HTTP| App
```

Jenkins is available at [http://localhost:8080](http://localhost:8080). The deployed application is available at [http://localhost:3000](http://localhost:3000), with its health endpoint at [http://localhost:3000/health](http://localhost:3000/health). Both services bind to the local machine only.

## Project structure

```text
.
├── .dockerignore         # Files excluded from Docker build contexts
├── .gitignore            # Excludes local credentials, dependencies, and generated files
├── Dockerfile            # Test and runtime application image targets
├── Dockerfile.jenkins    # Jenkins controller image with Docker CLI and required plugins
├── docker-compose.yml    # Local Jenkins service, ports, socket mount, and persistent volume
├── Jenkinsfile           # Declarative checkout, build, test, and deploy pipeline
├── package.json          # Application metadata and start/test scripts
├── server.js             # HTTP application
├── test/
│   └── server.test.js    # Automated endpoint tests
└── README.md
```

## Prerequisites

- Windows 11.
- Docker Desktop running with Linux containers enabled.
- Git.
- A GitHub account with access to the project repository.
- Node.js 24 is optional for running application tests directly on Windows; Docker can run the tests without a host Node.js installation.

Open PowerShell in the cloned project directory and confirm Docker is running:

```powershell
docker info
docker compose version
```

If `docker info` cannot reach the engine, start Docker Desktop and wait for startup to finish.

## Application setup

Run the application tests on Windows without installing dependencies:

```powershell
npm test
```

Start the application directly on Windows:

```powershell
npm start
```

The server listens on port `3000` by default. In another PowerShell window, check the endpoints:

```powershell
curl.exe --fail --show-error http://localhost:3000/
curl.exe --fail --show-error http://localhost:3000/health
```

The health endpoint responds with `{"status":"ok"}`. Press `Ctrl+C` in the server window to stop a locally started process.

## Docker implementation

The root `Dockerfile` defines two targets from `node:24-alpine`:

- `test` contains the test files and runs `npm test`.
- `runtime` contains the production application, runs as the non-root `node` user, and listens on container port `3000`.

Build both application image targets and run the tests in a container:

```powershell
docker build --target runtime --tag devops-jenkins-cicd:local .
docker build --target test --tag devops-jenkins-cicd-test:local .
docker run --rm devops-jenkins-cicd-test:local
```

The Jenkins pipeline deploys the stable container name `devops-jenkins-cicd` and publishes it on `127.0.0.1:3000`. To inspect the running deployment:

```powershell
docker ps --filter "name=devops-jenkins-cicd"
curl.exe --fail --show-error http://localhost:3000/health
```

The deployment uses the Jenkins build number as its image tag. Each successful deployment replaces the existing named application container, starts the new image, and checks `/health` before the pipeline succeeds.

## Jenkins setup and configuration

Jenkins is already configured for this project and runs locally as the `devops-jenkins` Docker Compose service. The controller image is defined in `Dockerfile.jenkins`; it includes the Docker CLI and the Jenkins Pipeline, Git, and GitHub plugins. The Compose configuration persists Jenkins data in a named `jenkins_home` volume and binds the web interface to `127.0.0.1:8080`.

To start or restart the existing Jenkins service from PowerShell:

```powershell
docker compose up --build --detach
docker compose ps
```

Open [http://localhost:8080](http://localhost:8080) and select the `devops-jenkins-cicd` job to see its build history and stage results. The existing job loads the `Jenkinsfile` from the GitHub repository using **Pipeline script from SCM** and the `main` branch.

Confirm that the Jenkins container can access the Docker Desktop engine:

```powershell
docker exec devops-jenkins docker version
docker exec devops-jenkins docker buildx version
```

The Compose file supports changing the local Jenkins host port if `8080` is already in use:

```powershell
$env:JENKINS_HTTP_PORT = "8081"
docker compose up --build --detach
```

With that setting, open [http://localhost:8081](http://localhost:8081). The application remains on port `3000`.

**Docker socket security:** Jenkins mounts `/var/run/docker.sock` so pipeline commands can build images and start containers using the host Docker Desktop engine. Access to this socket grants extensive control over the Docker host. This setup is intended for a trusted local demonstration: keep Jenkins bound to loopback, restrict access to the machine, and do not expose this Jenkins controller or its Docker socket to an untrusted network.

## Jenkins pipeline stages

The declarative `Jenkinsfile` runs these four stages:

1. **Checkout** — checks out the revision selected by the Jenkins SCM job.
2. **Build** — builds the application `runtime` and `test` Docker image targets, tagged with the Jenkins build number.
3. **Test** — runs the test image. A failing test stops the pipeline before deployment.
4. **Deploy** — removes the previous `devops-jenkins-cicd` container if present, starts the new image on `127.0.0.1:3000`, and retries the `/health` check. The pipeline fails if the application does not become healthy.

The pipeline disables concurrent builds to prevent overlapping deployments and has a 20-minute timeout. Docker image builds use `--pull` so they refresh their base image.

## GitHub integration and SCM polling

Jenkins monitors the repository's `main` branch using the `pollSCM('H/5 * * * *')` trigger in the `Jenkinsfile`. Jenkins checks for repository changes approximately every five minutes and automatically schedules a build when it finds a new commit. The controller must be running and able to access GitHub for polling to work.

The pipeline also declares Jenkins' `githubPush()` trigger, but **a GitHub webhook is not configured**. SCM polling is the verified automatic trigger for this local setup; no publicly reachable Jenkins endpoint is needed.

The Jenkins job is already configured with the GitHub repository URL:

```text
https://github.com/bhemnath7/devops-jenkins-cicd
```

It uses **Pipeline script from SCM**, branch `*/main`, and script path `Jenkinsfile`. No GitHub credentials are embedded in the repository. Because Jenkins is bound to localhost, GitHub cannot send it a webhook from the public internet.

## Execution and verification

Run the application tests locally:

```powershell
npm test
```

Inspect Jenkins and its builds:

```powershell
docker compose ps
docker exec devops-jenkins docker version
```

Open [the Jenkins job](http://localhost:8080/job/devops-jenkins-cicd/) and select a build to view its Checkout, Build, Test, and Deploy stage results.

Check the deployed application and container:

```powershell
curl.exe --fail --show-error http://localhost:3000/
curl.exe --fail --show-error http://localhost:3000/health
docker ps --filter "name=devops-jenkins-cicd"
```

To stop Jenkins without removing its saved configuration:

```powershell
docker compose down
```

The separately deployed application container is not stopped by `docker compose down`.

## Actual verification results

The following results have been verified for this project:

- The Node.js application runs and responds successfully at `/`; `/health` returns `{"status":"ok"}`.
- Three automated application tests pass.
- Both the runtime and test Docker image targets build successfully; the Docker-based test run passes.
- The runtime Docker container starts and the application is accessible at `http://localhost:3000`.
- Jenkins runs locally at `http://localhost:8080` and can use Docker to build and deploy containers.
- The Jenkins job `devops-jenkins-cicd` retrieves the `Jenkinsfile` from the GitHub repository using Pipeline script from SCM.
- Pipeline **Build #1** completed successfully, including Checkout, Build, Test, and Deploy. All three tests passed in Jenkins, and the deployment health check returned `{"status":"ok"}`.
- After a README change was pushed to GitHub, Jenkins SCM polling detected the commit without a manual build request. **Build #2** started automatically and completed successfully.

Automatic triggering was verified through SCM polling. No GitHub webhook was configured.

## Screenshots

No screenshots are currently included in the repository. Screenshots can be added here when captured:

- Jenkins job showing the successful pipeline stages.
- Jenkins Build #2 showing the automatically triggered successful run.
- The application response from `http://localhost:3000/health`.

## Conclusion

This project implements and verifies a local Jenkins and Docker CI/CD workflow for a small Node.js application. GitHub SCM polling triggers pipeline runs for new commits, tests must pass before deployment, and the deployed service is available locally on port `3000`. The implementation and setup are documented alongside the source code in the [GitHub repository](https://github.com/bhemnath7/devops-jenkins-cicd).
