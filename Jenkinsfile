pipeline {
    agent any

    options {
        disableConcurrentBuilds()
        timestamps()
        timeout(time: 20, unit: 'MINUTES')
    }

    triggers {
        githubPush()
        pollSCM('H/5 * * * *')
    }

    environment {
        APP_IMAGE = 'devops-jenkins-cicd'
        TEST_IMAGE = 'devops-jenkins-cicd-test'
        APP_CONTAINER = 'devops-jenkins-cicd'
        APP_PORT = '3000'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
                sh 'git rev-parse --short HEAD'
            }
        }

        stage('Build') {
            steps {
                sh '''
                    set -eu
                    docker build --pull --target runtime --tag "$APP_IMAGE:$BUILD_NUMBER" .
                    docker build --pull --target test --tag "$TEST_IMAGE:$BUILD_NUMBER" .
                '''
            }
        }

        stage('Test') {
            steps {
                sh 'docker run --rm "$TEST_IMAGE:$BUILD_NUMBER"'
            }
        }

        stage('Deploy') {
            steps {
                sh '''
                    set -eu

                    if docker container inspect "$APP_CONTAINER" >/dev/null 2>&1; then
                        docker container rm --force "$APP_CONTAINER"
                    fi

                    docker run --detach \
                        --name "$APP_CONTAINER" \
                        --publish "127.0.0.1:$APP_PORT:3000" \
                        --restart unless-stopped \
                        "$APP_IMAGE:$BUILD_NUMBER"

                    attempt=0
                    until docker run --rm \
                        --network "container:$APP_CONTAINER" \
                        node:24-alpine \
                        node -e "fetch('http://127.0.0.1:$APP_PORT/health').then(async response => { if (!response.ok) process.exit(1); console.log(await response.text()); }).catch(() => process.exit(1))"
                    do
                        attempt=$((attempt + 1))
                        if [ "$attempt" -ge 15 ]; then
                            echo 'Deployed application did not become healthy.'
                            exit 1
                        fi
                        sleep 1
                    done
                '''
            }
        }
    }
}
