// Pipeline CI/CD de calidad de AyniMarket para Jenkins (equivalente a .github/workflows/ci.yml).
//
// Requisitos del agente (etiqueta "docker"):
//   - Linux con Docker (para k6, OWASP ZAP y la imagen de la aplicación) y curl.
//   - Plugin NodeJS con una instalación llamada "node22" (Node.js 22.13 o superior).
//   - Plugins: Pipeline, JUnit, Timestamper, Workspace Cleanup.
//   - Opcional: plugin SonarQube Scanner con un servidor llamado "sonarqube" y la variable SONAR_ACTIVO=true.
//
// Puertos usados en paralelo (no chocan): E2E 3100, Lighthouse 3400, k6 3500, estrés 3600, ZAP 3700, Docker 3800.

pipeline {
  agent { label 'docker' }

  tools { nodejs 'node22' }

  options {
    timestamps()
    timeout(time: 60, unit: 'MINUTES')
    disableConcurrentBuilds(abortPrevious: true)
    buildDiscarder(logRotator(numToKeepStr: '20'))
  }

  environment {
    CI = 'true'
    RATE_LIMIT = 'off'
    NPM_CONFIG_FUND = 'false'
    NPM_CONFIG_AUDIT = 'false'
  }

  stages {
    stage('Preparar') {
      steps {
        sh 'node --version && npm --version'
        sh 'npm ci'
        sh 'mkdir -p reports'
      }
    }

    stage('Análisis estático (ESLint)') {
      steps {
        sh 'npx eslint . && npx eslint . --format json --output-file reports/eslint.json'
      }
    }

    stage('Unitarias e integración (Jest, cobertura ≥ 75 %)') {
      steps {
        sh 'npm run test:coverage -- --ci'
      }
      post {
        always { junit allowEmptyResults: true, testResults: 'reports/jest-junit.xml' }
      }
    }

    stage('Aceptación (Cucumber / Gherkin)') {
      steps {
        sh 'npm run test:bdd'
      }
    }

    stage('Mutación (Stryker, umbral 70 %)') {
      steps {
        sh 'npm run test:mutacion'
      }
    }

    stage('SonarQube') {
      // Se activa definiendo SONAR_ACTIVO=true en el job cuando hay un servidor "sonarqube" configurado.
      when { expression { return env.SONAR_ACTIVO == 'true' } }
      steps {
        withSonarQubeEnv('sonarqube') {
          sh 'npx --yes -p sonarqube-scanner sonar-scanner'
        }
      }
    }

    stage('Pruebas de sistema y no funcionales') {
      parallel {
        stage('E2E + accesibilidad (Playwright, axe, Lighthouse)') {
          steps {
            sh 'npx playwright install --with-deps chromium firefox'
            sh 'npm run test:e2e'
            sh 'LH_PORT=3400 npm run test:lighthouse'
          }
          post {
            always { junit allowEmptyResults: true, testResults: 'reports/playwright-junit.xml' }
          }
        }

        stage('Carga (k6, 50 VU, P95 ≤ 2.5 s)') {
          steps {
            sh '''
              PORT=3500 node scripts/e2e-server.js > k6-servidor.log 2>&1 &
              PID=$!
              trap 'kill $PID 2>/dev/null || true' EXIT
              npx --yes wait-on -t 60000 http://localhost:3500/api/salud
              docker run --rm --network host -u "$(id -u):$(id -g)" \
                -v "$WORKSPACE:/w" -w /w grafana/k6:0.49.0 \
                run --summary-export=reports/k6-resumen.json \
                -e BASE_URL=http://localhost:3500 perf/k6-carga.js
            '''
          }
        }

        stage('Estrés (50 → 200 + pico 400, recuperación)') {
          steps {
            sh 'ESTRES_PORT=3600 npm run test:estres:node'
          }
        }

        stage('Seguridad (npm audit + OWASP ZAP)') {
          steps {
            sh 'npm audit --json > reports/npm-audit.json || true'
            sh 'npm audit --omit=dev --json > reports/npm-audit-produccion.json || true'
            sh 'npm audit --omit=dev --audit-level=high'
            sh '''
              PORT=3700 node scripts/e2e-server.js > zap-servidor.log 2>&1 &
              PID=$!
              trap 'kill $PID 2>/dev/null || true' EXIT
              npx --yes wait-on -t 60000 http://localhost:3700/api/salud
              mkdir -p zap && cp security/zap-reglas.tsv zap/ && chmod -R a+rwx zap
              docker run --rm --network host -v "$WORKSPACE/zap:/zap/wrk:rw" \
                ghcr.io/zaproxy/zaproxy:stable zap-baseline.py \
                -t http://localhost:3700 -c zap-reglas.tsv \
                -r zap-reporte.html -J zap-reporte.json -a -j
            '''
          }
          post {
            always { sh 'cp zap/zap-reporte.* reports/ 2>/dev/null || true' }
          }
        }

        stage('Imagen Docker + prueba de humo') {
          steps {
            sh '''
              NOMBRE="aynimarket-$BUILD_NUMBER"
              trap 'docker logs "$NOMBRE" || true; docker rm -f "$NOMBRE" >/dev/null 2>&1 || true' EXIT
              docker build -t "aynimarket:$BUILD_NUMBER" .
              docker run -d --name "$NOMBRE" -p 3800:3000 \
                -e JWT_SECRET="$BUILD_TAG-solo-ci" -e NODE_ENV=development \
                "aynimarket:$BUILD_NUMBER"
              for i in $(seq 1 30); do curl -fs http://localhost:3800/api/salud && break; sleep 1; done
              curl -fs http://localhost:3800/api/salud
              curl -fs http://localhost:3800/api/productos | grep -q productos
            '''
          }
        }
      }
    }

    stage('Registro consolidado (IEEE 829)') {
      steps {
        sh 'npm run reporte'
      }
    }
  }

  post {
    always {
      archiveArtifacts allowEmptyArchive: true, artifacts: 'reports/**, coverage/**, test-results/**, *.log'
    }
    cleanup {
      cleanWs(deleteDirs: true, notFailBuild: true)
    }
  }
}
