@echo off
rem Ko-PII-Mask setup helper. Runs only in the folder it is placed in. Sends nothing.
setlocal
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo  Ko-PII-Mask 설치 도우미
echo.
echo [1/4] 필요한 파일 확인
set MISSING=
if exist "pyproject.toml" (echo   있음  도구 소스) else (echo   없음  도구 소스: 이 파일을 ko-pii-mask 폴더 안에 넣고 실행하세요& set MISSING=1)
if exist "models\ko-pii-mask-encoder\model.safetensors" (echo   있음  탐지 모델) else (echo   없음  탐지 모델: models\ko-pii-mask-encoder 폴더& set MISSING=1)
if exist "tools\gitleaks\gitleaks.exe" (echo   있음  gitleaks) else (echo   없음  gitleaks: tools\gitleaks 폴더& set MISSING=1)
if defined MISSING goto missing
echo.
echo [2/4] 파일이 온전한지 확인 (잠시 걸립니다)
certutil -hashfile "models\ko-pii-mask-encoder\model.safetensors" SHA256 | findstr /i "fd004f38d7df9d65c3dae5277f0bbe54d1df0ecb15a0f3372682f0182730a896" >nul
if errorlevel 1 goto damaged
certutil -hashfile "tools\gitleaks\gitleaks.exe" SHA256 | findstr /i "17157e2ee8b76fc8b1d8bee607a250e34b8a8023c8bc81822d4b5ee4d78fcb7c" >nul
if errorlevel 1 goto damaged
echo   이상 없음
echo.
echo [3/4] 패키지 설치
echo   Python 3.12, PyTorch 등 약 2.6GB를 인터넷에서 내려받습니다. 디스크는 약 4.2GB를 씁니다.
echo   설치 프로그램 uv가 없으면 winget으로 먼저 설치합니다.
choice /c YN /m "  회사에서 설치를 허락받았고, 계속할까요"
if errorlevel 2 goto cancelled
set "UV=uv"
where uv >nul 2>nul
if not errorlevel 1 goto sync
where winget >nul 2>nul
if errorlevel 1 goto nowinget
winget install --id astral-sh.uv -e
set "UV=%LOCALAPPDATA%\Microsoft\WinGet\Links\uv.exe"
if not exist "%UV%" goto reopen
:sync
"%UV%" sync --no-dev
if errorlevel 1 goto failed
echo.
echo [4/4] 실행 확인
"%UV%" run --no-sync ko-pii-mask --help >nul
if errorlevel 1 goto failed
echo.
echo  설치가 끝났습니다. 사이트의 "3. 검사하기"로 넘어가세요.
echo.
pause
exit /b 0
:missing
echo.
echo  빠진 것을 넣고 다시 실행하세요. 아직 아무것도 설치하지 않았습니다.
goto stop
:damaged
echo.
echo  모델이나 gitleaks 파일이 원본과 다릅니다. 집 PC에서 다시 복사하세요. 설치하지 않았습니다.
goto stop
:cancelled
echo.
echo  설치하지 않고 끝냅니다.
goto stop
:nowinget
echo.
echo  winget을 쓸 수 없습니다. 회사 정책일 수 있으니 우회하지 말고 담당자에게 문의하세요.
goto stop
:reopen
echo.
echo  uv 설치를 확인하지 못했습니다. 이 창을 닫고 파일을 다시 실행하세요.
goto stop
:failed
echo.
echo  설치하지 못했습니다. 위의 오류 문장을 확인하세요. 회사 보안망이 막았다면 담당자에게 문의하세요.
goto stop
:stop
echo.
pause
exit /b 1
