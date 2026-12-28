!define INKLY_EXPLORER "${__FILEDIR__}\..\target\release\InklyExplorer.dll"
!macro InklyVerb ID NAME
  WriteRegStr HKCU "Software\Classes\CLSID\{73EA9337-8574-46A1-B38E-740341302CC${ID}}\InprocServer32" "" "$INSTDIR\InklyExplorer.dll"
  WriteRegStr HKCU "Software\Classes\CLSID\{73EA9337-8574-46A1-B38E-740341302CC${ID}}\InprocServer32" "ThreadingModel" "Both"
  WriteRegStr HKCU "Software\Classes\*\shell\Inkly${NAME}" "ExplorerCommandHandler" "{73EA9337-8574-46A1-B38E-740341302CC${ID}}"
  WriteRegStr HKCU "Software\Classes\*\shell\Inkly${NAME}" "MultiSelectModel" "Player"
!macroend
!macro NSIS_HOOK_POSTINSTALL
  SetRegView 64
  File "${INKLY_EXPLORER}"
  !insertmacro InklyVerb 1 Combine
  WriteRegStr HKCU "Software\Classes\*\shell\InklyCombine" "Icon" "$INSTDIR\inkly.exe,0"
  ; Remove the extra verb when upgrading an earlier build.
  DeleteRegKey HKCU "Software\Classes\*\shell\InklyArrange"
  DeleteRegKey HKCU "Software\Classes\CLSID\{73EA9337-8574-46A1-B38E-740341302CC2}"
!macroend
!macro NSIS_HOOK_PREUNINSTALL
  SetRegView 64
  DeleteRegKey HKCU "Software\Classes\*\shell\InklyCombine"
  DeleteRegKey HKCU "Software\Classes\*\shell\InklyArrange"
  DeleteRegKey HKCU "Software\Classes\CLSID\{73EA9337-8574-46A1-B38E-740341302CC1}"
  DeleteRegKey HKCU "Software\Classes\CLSID\{73EA9337-8574-46A1-B38E-740341302CC2}"
  Delete /REBOOTOK "$INSTDIR\InklyExplorer.dll"
!macroend
