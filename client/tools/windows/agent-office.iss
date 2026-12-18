; The Windows installer of Agent Office (Inno Setup 6). It installs for the person who runs it, with no administrator
; and no question about folders: into %LOCALAPPDATA%\Programs\Agent Office, with a Start menu entry. It registers
; agentoffice: links the same way the app does at its start (client/app/net/link_scheme.gd), so an invite link's
; "Open in Agent Office" works right after the install, before the app's first start. The last page offers to open
; the app. The uninstaller ends the app if it is running (a running Agent Office.exe could not be deleted), then
; removes the app, its Start menu entry and the links' registration; the person's sign-ins and settings stay. The
; installer is not signed: Windows SmartScreen asks once (docs/install-apps.md).
;
; The release workflow (.github/workflows/release-apps.yml) builds it, and client-builds.yml builds and tries it on
; every change (client/tools/windows/check_installer.ps1):
;   ISCC.exe /DAppVersion=1.2.3 /DSourceDir=<folder with Agent Office.exe> /DOutputDir=<folder> agent-office.iss
; It writes agent-office-windows-setup.exe into OutputDir.

#ifndef AppVersion
  #define AppVersion "0.1.0"
#endif
#ifndef SourceDir
  #define SourceDir "..\..\build\windows"
#endif
#ifndef OutputDir
  #define OutputDir "..\..\build\windows"
#endif
#define AppName "Agent Office"
#define AppExe "Agent Office.exe"
#define Scheme "agentoffice"

[Setup]
; The id Windows knows the installed app by: never change it, or a new version installs next to the old one.
AppId={{9281528F-67D1-45F5-9CBD-C39E186D8449}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher=Agent Office contributors
AppPublisherURL=https://agentontheboard.dev
AppSupportURL=https://agentontheboard.dev
VersionInfoVersion={#AppVersion}
VersionInfoProductName={#AppName}
VersionInfoDescription={#AppName} installer
PrivilegesRequired=lowest
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableReadyPage=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
OutputDir={#OutputDir}
OutputBaseFilename=agent-office-windows-setup
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
UninstallDisplayIcon={app}\{#AppExe}
UninstallDisplayName={#AppName}
; Setup closes a running app before it replaces its files (Windows' Restart Manager); the uninstaller ends it itself
; ([Code] below). The app makes no named mutex for AppMutex: a Godot app cannot.
CloseApplications=yes
RestartApplications=no

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[InstallDelete]
; The app is one file: its pack is inside it (export_presets.cfg, embed_pck). Older builds had it beside the app, and
; an update removes that file (the app would not read it).
Type: files; Name: "{app}\Agent Office.pck"

[Files]
Source: "{#SourceDir}\{#AppExe}"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\{#AppExe}"

[Registry]
; As link_scheme.gd writes it: the key is emptied first, so nothing of an older registration stays.
Root: HKCU; Subkey: "Software\Classes\{#Scheme}"; Flags: deletekey uninsdeletekey; ValueType: string; ValueName: ""; ValueData: "URL:{#AppName}"
Root: HKCU; Subkey: "Software\Classes\{#Scheme}"; ValueType: string; ValueName: "URL Protocol"; ValueData: ""
Root: HKCU; Subkey: "Software\Classes\{#Scheme}\DefaultIcon"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExe}"",0"
Root: HKCU; Subkey: "Software\Classes\{#Scheme}\shell\open\command"; ValueType: string; ValueName: ""; ValueData: """{app}\{#AppExe}"" -- ""--uri=%1"""

[Run]
Filename: "{app}\{#AppExe}"; Description: "Open {#AppName}"; Flags: nowait postinstall skipifsilent

[Code]
// Ends the copies of the app that run from this install, and waits until they are gone. Other copies (one from the
// zip, in another folder) are left alone. The app keeps nothing unsaved: an office lives on its server. When Windows
// does not say which programs run, the uninstall goes on as before.
procedure StopApp();
var
  Locator, Wmi, Procs, P: Variant;
  Exe, Path: String;
  I, N, Found, Tries, Pid, ResultCode: Integer;
begin
  Exe := ExpandConstant('{app}\{#AppExe}');
  Found := 0;
  Tries := 0;
  try
    Locator := CreateOleObject('WbemScripting.SWbemLocator');
    Wmi := Locator.ConnectServer('.', 'root\CIMV2');
    // the first look ends them; the next ones (every 200 ms, 10 seconds at most) wait until they are gone
    repeat
      if Tries > 0 then
        Sleep(200);
      Tries := Tries + 1;
      Found := 0;
      Procs := Wmi.ExecQuery('SELECT ProcessId, ExecutablePath FROM Win32_Process WHERE Name = ''{#AppExe}''');
      N := Procs.Count;
      for I := 0 to N - 1 do
      begin
        P := Procs.ItemIndex(I);
        if not VarIsNull(P.ExecutablePath) then
        begin
          Path := P.ExecutablePath;
          if CompareText(Path, Exe) = 0 then
          begin
            Found := Found + 1;
            if Tries = 1 then
            begin
              Pid := P.ProcessId;
              Log('Ending the running app, process ' + IntToStr(Pid));
              Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /PID ' + IntToStr(Pid), '', SW_HIDE, ewWaitUntilTerminated,
                ResultCode);
            end;
          end;
        end;
      end;
    until (Found = 0) or (Tries >= 50);
    if Found > 0 then
      Log('The app still runs after 10 seconds: some of its files may stay');
  except
    Log('Could not end the running app: ' + GetExceptionMessage);
  end;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then
    StopApp();
end;
