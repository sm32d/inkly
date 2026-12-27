#define UNICODE
#pragma comment(linker, "/EXPORT:DllGetClassObject")
#pragma comment(linker, "/EXPORT:DllCanUnloadNow")
#define NOMINMAX
#include <windows.h>
#include <shobjidl.h>
#include <shlwapi.h>
#include <wrl.h>
#include <string>
#include <vector>
#include <algorithm>
using namespace Microsoft::WRL;
using namespace std;
extern "C" IMAGE_DOS_HEADER __ImageBase;
constexpr GUID combine = {0x73ea9337,0x8574,0x46a1,{0xb3,0x8e,0x74,0x03,0x41,0x30,0x2c,0xc1}};
constexpr GUID arrange = {0x73ea9337,0x8574,0x46a1,{0xb3,0x8e,0x74,0x03,0x41,0x30,0x2c,0xc2}};

static bool selection(IShellItemArray* items, vector<wstring>& paths) {
    wchar_t local[32768];
    const auto size = GetEnvironmentVariableW(L"LOCALAPPDATA",local,32768);
    if (size && size<32768 && GetFileAttributesW((wstring(local)+LR"(\app.inkly.desktop\hide-explorer-actions)").c_str())!=INVALID_FILE_ATTRIBUTES) return false;
    DWORD n = 0;
    if (!items || FAILED(items->GetCount(&n)) || !n) return false;
    for (DWORD i=0; i<n; i++) {
        ComPtr<IShellItem> item;
        PWSTR path = nullptr;
        if (FAILED(items->GetItemAt(i,&item)) || FAILED(item->GetDisplayName(SIGDN_FILESYSPATH,&path))) return false;
        paths.emplace_back(path);
        CoTaskMemFree(path);
        if (!PathMatchSpecW(paths.back().c_str(),L"*.png;*.jpg;*.jpeg;*.webp;*.bmp;*.gif;*.avif;*.heic;*.heif;*.pdf")) return false;
    }
    return n>1 || !PathMatchSpecW(paths[0].c_str(),L"*.pdf");
}

// Pass one selection in a private child environment. No shell quoting, temp files or command-line length limit.
static HRESULT launch(bool review, const vector<wstring>& paths) {
    wchar_t dll[32768];
    DWORD len = GetModuleFileNameW((HMODULE)&__ImageBase,dll,32768);
    if (!len || len>=32768) return E_FAIL;
    wstring exe(dll);
    exe = exe.substr(0,exe.find_last_of(L'\\')+1)+L"inkly.exe";
    wstring cmd = L"\""+exe+(review ? L"\" --inkly-arrange" : L"\" --inkly-combine");
    vector<wstring> vars;
    auto block = GetEnvironmentStringsW();
    if (!block) return E_FAIL;
    for (auto p=block; *p; p+=wcslen(p)+1)
        if (_wcsnicmp(p,L"INKLY_INPUT_",12)) vars.emplace_back(p);
    FreeEnvironmentStringsW(block);
    vars.emplace_back(L"INKLY_INPUT_COUNT="+to_wstring(paths.size()));
    for (size_t i=0;i<paths.size();++i) vars.emplace_back(L"INKLY_INPUT_"+to_wstring(i)+L"="+paths[i]);
    sort(vars.begin(),vars.end(),[](auto& a,auto& b){ return _wcsicmp(a.c_str(),b.c_str())<0; });
    wstring env;
    for (auto& v:vars) { env+=v; env+=L'\0'; }
    STARTUPINFOW si{sizeof(si)};
    PROCESS_INFORMATION pi{};
    if (!CreateProcessW(exe.c_str(),cmd.data(),nullptr,nullptr,FALSE,CREATE_UNICODE_ENVIRONMENT,env.data(),nullptr,&si,&pi))
        return HRESULT_FROM_WIN32(GetLastError());
    CloseHandle(pi.hThread);
    CloseHandle(pi.hProcess);
    return S_OK;
}

class Command final : public RuntimeClass<RuntimeClassFlags<ClassicCom>,IExplorerCommand> {
public:
    bool review=false;
    HRESULT STDMETHODCALLTYPE GetTitle(IShellItemArray* items, PWSTR* out) override {
        DWORD n=0;
        if (items) items->GetCount(&n);
        return SHStrDupW(review ? L"Combine and arrange…" : n==1 ? L"Convert to PDF" : L"Combine into PDF",out);
    }
    HRESULT STDMETHODCALLTYPE GetIcon(IShellItemArray*,PWSTR*) override {return E_NOTIMPL;}
    HRESULT STDMETHODCALLTYPE GetToolTip(IShellItemArray*,PWSTR*) override {return E_NOTIMPL;}
    HRESULT STDMETHODCALLTYPE GetCanonicalName(GUID* id) override {*id=review?arrange:combine;return S_OK;}
    HRESULT STDMETHODCALLTYPE GetState(IShellItemArray* items, BOOL, EXPCMDSTATE* state) override try {
        vector<wstring> paths;
        *state=selection(items,paths) && (!review || paths.size()>1) ? ECS_ENABLED : ECS_HIDDEN;
        return S_OK;
    } catch (...) {return E_FAIL;}
    HRESULT STDMETHODCALLTYPE Invoke(IShellItemArray* items,IBindCtx*) override try {
        vector<wstring> paths;
        return selection(items,paths) ? launch(review,paths) : E_INVALIDARG;
    } catch (...) {return E_FAIL;}
    HRESULT STDMETHODCALLTYPE GetFlags(EXPCMDFLAGS* flags) override {*flags=ECF_DEFAULT;return S_OK;}
    HRESULT STDMETHODCALLTYPE EnumSubCommands(IEnumExplorerCommand**) override {return E_NOTIMPL;}
};
class Factory final : public RuntimeClass<RuntimeClassFlags<ClassicCom>,IClassFactory> {
public:
    bool review=false;
    HRESULT STDMETHODCALLTYPE CreateInstance(IUnknown* outer,REFIID iid,void** out) override {
        if (outer) return CLASS_E_NOAGGREGATION;
        auto cmd=Make<Command>();
        if (!cmd) return E_OUTOFMEMORY;
        cmd->review=review;
        return cmd.CopyTo(iid,out);
    }
    HRESULT STDMETHODCALLTYPE LockServer(BOOL lock) override {
        auto& m=Module<InProc>::GetModule();
        if(lock) m.IncrementObjectCount(); else m.DecrementObjectCount();
        return S_OK;
    }
};
STDAPI DllGetClassObject(REFCLSID id,REFIID iid,void** out) {
    if (id!=combine && id!=arrange) return CLASS_E_CLASSNOTAVAILABLE;
    auto factory=Make<Factory>();
    if (!factory) return E_OUTOFMEMORY;
    factory->review=id==arrange;
    return factory.CopyTo(iid,out);
}
STDAPI DllCanUnloadNow() {
    return Module<InProc>::GetModule().GetObjectCount()==0 ? S_OK : S_FALSE;
}
