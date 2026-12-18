pipeline {
    agent { label 'trading-qa' }

    options {
        disableConcurrentBuilds()
        timeout(time: 30, unit: 'MINUTES')
        timestamps()
    }

    parameters {
        choice(name: 'QA_STACK_MODE', choices: ['compose', 'external'],
               description: 'Start the QA Compose stack or use a running isolated QA stack.')
    }

    stages {
        stage('Prepare') {
            steps {
                sh 'rm -rf qa/results && mkdir -p qa/results'
                script {
                    if (params.QA_STACK_MODE == 'external') {
                        sh 'qa/stack.sh check'
                    } else {
                        env.QA_COMPOSE_PROJECT = 'trading-simulator-qa-' +
                            sh(script: 'openssl rand -hex 6', returnStdout: true).trim()
                        sh 'qa/stack.sh up'
                    }
                }
            }
        }

        stage('Selenium') {
            steps {
                catchError(buildResult: 'FAILURE', stageResult: 'FAILURE', catchInterruptions: false) {
                    sh 'qa/selenium/run.sh'
                }
            }
        }

        stage('Cypress') {
            steps {
                catchError(buildResult: 'FAILURE', stageResult: 'FAILURE', catchInterruptions: false) {
                    sh 'npm ci --prefix qa/cypress && qa/cypress/run.sh'
                }
            }
        }

        stage('JMeter') {
            steps {
                catchError(buildResult: 'FAILURE', stageResult: 'FAILURE', catchInterruptions: false) {
                    sh 'qa/jmeter/run.sh'
                }
            }
        }
    }

    post {
        always {
            script {
                try {
                    sh 'python3 qa/reports/traceability.py'
                } finally {
                    sh script: 'if [ "${QA_STACK_MODE:-compose}" = compose ] && [ -n "${QA_COMPOSE_PROJECT:-}" ]; then qa/stack.sh logs > qa/results/stack.log; fi', returnStatus: true
                    archiveArtifacts artifacts: 'qa/results/**, qa/reports/defects.md, qa/reports/evidence/**', allowEmptyArchive: true
                }
            }
            junit testResults: 'qa/results/selenium/junit/TEST-*.xml,qa/results/cypress/junit/results-*.xml', allowEmptyResults: true
            publishHTML(target: [
                reportDir: 'qa/results/selenium', reportFiles: 'index.html',
                reportName: 'Selenium Extent Report', keepAll: true, allowMissing: true
            ])
            publishHTML(target: [
                reportDir: 'qa/results/jmeter/dashboard', reportFiles: 'index.html',
                reportName: 'JMeter Dashboard', keepAll: true, allowMissing: true
            ])
        }
        cleanup {
            sh 'if [ "${QA_STACK_MODE:-compose}" = compose ] && [ -n "${QA_COMPOSE_PROJECT:-}" ]; then qa/stack.sh down; fi'
        }
    }
}
