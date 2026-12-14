class_name Keychain
extends RefCounted
## Keeps a secret per account in the operating system's secret store, so a person stays signed in between starts.
##
## macOS: the login keychain, through /usr/bin/security (one generic password per office, service
## "agent-office"). The secret reaches `security` on its standard input, never on its command line, where other
## processes could read it.
## Windows: encrypted with the person's Windows data protection key (DPAPI, CurrentUser scope), as Microsoft's own
## sign-in library keeps its token cache, in a file in the app's data folder (sign-in/). Windows PowerShell does the
## encryption: the secret reaches it on its standard input and comes back on its standard output, never on a
## command line; only this Windows account can decrypt it.
## Android: sealed (AES-GCM) with a key that the Android Keystore keeps, in the phone's secure hardware where it has
## some: the key never leaves it, not even to this app. The sealed secret is a file in the app's data folder
## (sign-in/), as on Windows. Godot's JavaClassWrapper calls Android's own classes, so this needs no plugin. A copy
## of the app's data on another phone (a restored backup) cannot be opened there: the person signs in again.
## iOS: the iOS Keychain (a generic password per office, service "agent-office"), kept on this device only and
## readable once the phone has been unlocked after a start; a backup restored on another phone has no copy, as on
## Android. GDScript cannot reach the Keychain, so iOS builds carry AppleKeychain, a small extension in C
## (client/native/apple_keychain/, built before an iOS export); without it iOS keeps nothing and people there sign
## in with a code at each start.

## A secret of keep() was written, or could not be.
signal written(ok: bool)

const SERVICE := "agent-office"
const SECURITY := "/usr/bin/security"
const DPAPI_ENTROPY := "agent-office"
const MAX_LINE := 4000   ## security -i reads lines of at most 4096 bytes
const SEALED_MAGIC := "AOK1"   ## an Android sealed file: these 4 bytes, the 12-byte nonce, then the sealed secret
const APPLE_KEYCHAIN := &"AppleKeychain"   ## the iOS extension's class (client/native/apple_keychain/)
const ERR_SEC_ITEM_NOT_FOUND := -25300     ## errSecItemNotFound: the Keychain has no such item

## One Android Keystore call at a time: the app keeps a sign-in from a worker thread.
static var _android_lock := Mutex.new()
## Keep secrets through AppleKeychain: on iOS; tests set it where a stand-in of the extension is loaded.
static var apple_keychain := OS.get_name() == "iOS"

## A keychain file to use instead of the login keychain (macOS tests use a keychain of their own).
var keychain_path := ""
## The service the secrets are kept under (tests use one of their own, so they never touch a person's sign-in).
var service := SERVICE

## account -> [secret, ends]: the last word of keep() and forget() until it is done ("": none). `ends`: what is in the
## store goes first (a forget() that a keep() came after, before it was done: a write that fails must not leave it there).
var _asked := {}
var _asked_lock := Mutex.new()   ## guards _asked, for a moment
var _words := {}                 ## account -> how many words there were on it in this run (words())
var _store_lock := Mutex.new()   ## one change of the store at a time


# --- what the app calls ------------------------------------------------------------------------------------------
# A change of the store takes some tens of milliseconds, on Windows up to seconds, so keep() makes it on a worker thread.
# For each account the last word counts, also when the store does it late: after a sign-out nothing is kept, whatever
# still waited or ran before it.

## Keeps `secret` for `account`, soon. Urgent: once the provider has renewed a sign-in, the kept one no longer works, so
## the new one must be kept before the app can be closed, not after the office's textures have loaded.
func keep(account: String, secret: String) -> void:
	_ask(account, secret)
	AppQuit.run_task(_do_asked.bind(account), AppQuit.KEEPS, true)


## Keeps nothing for `account` any more: the store has it out when this returns. While the store is busy with another
## change, it has it out right after that one, and the app's quit waits for it.
func forget(account: String) -> void:
	_ask(account, "")
	if _store_lock.try_lock():
		_do_asked(account)
		_store_lock.unlock()
	else:
		AppQuit.run_task(_do_asked.bind(account), AppQuit.KEEPS, true)


## The secret kept for `account`, or "" when there is none, as it is once the last word is done.
func kept(account: String) -> String:
	_asked_lock.lock()
	var word: Array = _asked.get(account, [])
	_asked_lock.unlock()
	return String(word[0]) if not word.is_empty() else self.load(account)


## How many times keep() and forget() were asked for `account` in this run. The same number later says that nobody signed
## in or out there meanwhile, without a read of the store (on Windows a read takes a second or two).
func words(account: String) -> int:
	return int(_words.get(account, 0))


func _ask(account: String, secret: String) -> void:
	_words[account] = words(account) + 1
	_asked_lock.lock()
	var before: Array = _asked.get(account, ["", false])
	_asked[account] = [secret, secret.is_empty() or before[1]]
	_asked_lock.unlock()


func _do_asked(account: String) -> void:
	_store_lock.lock()
	_asked_lock.lock()
	var word: Array = _asked.get(account, [])
	_asked_lock.unlock()
	if not word.is_empty():   # (empty: a change before this one did the last word already)
		if word[1]:
			erase(account)
		if not String(word[0]).is_empty():
			written.emit.call_deferred(save(account, word[0]))
		_asked_lock.lock()
		if is_same(_asked.get(account), word):
			_asked.erase(account)
		_asked_lock.unlock()
	_store_lock.unlock()


# --- the store ---------------------------------------------------------------------------------------------------

func available() -> bool:
	if apple_keychain:
		return ClassDB.class_exists(APPLE_KEYCHAIN)
	match OS.get_name():
		"macOS":
			return FileAccess.file_exists(SECURITY)
		"Windows":
			return FileAccess.file_exists(_powershell())
		"Android":
			return true
		"Web":
			return false   # a web page reaches no keychain: its sign-in is not kept (never in the page's storage)
	return false


## Writes `secret` for `account` (replacing what was there), here and now. False when it could not.
func save(account: String, secret: String) -> bool:
	if not available() or not _plain(account) or not _plain(service) or secret.is_empty():
		return false
	if apple_keychain:
		return _apple_save(account, secret)
	if OS.get_name() == "Windows":
		return _windows_save(account, secret)
	if OS.get_name() == "Android":
		return _android_save(account, secret)
	# -U: update an existing item. A token in plain token characters goes in as it is, joined to -w (so a first "-"
	# is the token's, not an option); anything else as hex (-X), so no character in it needs quoting. Hex is twice
	# as long: a long token that went in as hex because of its first "-" was refused (over the line limit)
	var data := ("-w" + secret) if _token_chars(secret) else ("-X " + secret.to_utf8_buffer().hex_encode())
	var cmd := "add-generic-password -U -a %s -s %s %s" % [account, service, data]
	if not keychain_path.is_empty():
		cmd += " " + keychain_path
	if cmd.to_utf8_buffer().size() > MAX_LINE:
		# security -i reads lines of at most 4096 bytes: a longer one would end up as two commands
		push_warning("keychain: this sign-in is too long to keep (%d characters)" % secret.length())
		return false
	return _run_interactive(cmd + "\n") == 0


## Reads the secret for `account`, or "" when there is none.
func load(account: String) -> String:
	if not available() or not _plain(account) or not _plain(service):
		return ""
	if apple_keychain:
		return _apple_load(account)
	if OS.get_name() == "Windows":
		return _windows_load(account)
	if OS.get_name() == "Android":
		return _android_load(account)
	var args := PackedStringArray(["find-generic-password", "-a", account, "-s", service, "-w"])
	if not keychain_path.is_empty():
		args.append(keychain_path)
	var out := []
	if OS.execute(SECURITY, args, out, false) != 0 or out.is_empty():
		return ""
	return String(out[0]).strip_edges()


func erase(account: String) -> void:
	if not available() or not _plain(account) or not _plain(service):
		return
	if apple_keychain:
		_apple_erase(account)
		return
	if OS.get_name() == "Windows" or OS.get_name() == "Android":
		var f := sealed_file(account)
		if FileAccess.file_exists(f):
			DirAccess.remove_absolute(f)
		return
	var args := PackedStringArray(["delete-generic-password", "-a", account, "-s", service])
	if not keychain_path.is_empty():
		args.append(keychain_path)
	OS.execute(SECURITY, args, [], false)


## Runs `security -i` with these commands on its standard input: 0 when it did them without a complaint. It takes
## some tens of milliseconds: callers on the main thread use a worker thread for it once the office is on screen.
func _run_interactive(commands: String) -> int:
	var p := OS.execute_with_pipe(SECURITY, ["-i"], true)
	if p.is_empty():
		return -1
	var stdio: FileAccess = p["stdio"]
	stdio.store_string(commands)
	stdio.flush()
	# the end of its input ends security's interactive mode (it has no quit command: "quit" is an error)
	stdio.close()
	var pid: int = p["pid"]
	var t0 := Time.get_ticks_msec()
	while OS.is_process_running(pid):
		if Time.get_ticks_msec() - t0 > 10000:
			OS.kill(pid)
			return -1
		OS.delay_msec(5)
	var err: FileAccess = p["stderr"]
	var said := err.get_as_text() if err != null else ""
	if err != null:
		err.close()
	if said.strip_edges().is_empty():
		return OS.get_process_exit_code(pid)
	push_warning("keychain: %s" % said.strip_edges().left(200))
	return 1


# --- Windows -----------------------------------------------------------------------------------------------------

## The file that holds `account`'s encrypted secret (Windows and Android): named by a hash, so the office's address
## is not in its name.
func sealed_file(account: String) -> String:
	var ext := ".sealed" if OS.get_name() == "Android" else ".dpapi"
	return OS.get_user_data_dir().path_join("sign-in").path_join((service + "\n" + account).sha256_text() + ext)


static func _powershell() -> String:
	var root := OS.get_environment("SystemRoot")
	return (root if not root.is_empty() else "C:\\Windows").path_join("System32/WindowsPowerShell/v1.0/powershell.exe")


## A PowerShell script that protects its standard input's line (base64) into the file, or prints the file's secret
## (base64) on its standard output. Exit codes: 0 done, 3 no file, 1 failed (the reason on standard error).
static func _dpapi_script(op: String, path: String) -> String:
	var body := ""
	if op == "save":
		body = ("$s = [Convert]::FromBase64String([Console]::In.ReadLine())\n"
			+ "$b = [Security.Cryptography.ProtectedData]::Protect($s, $e, 'CurrentUser')\n"
			+ "[IO.File]::WriteAllBytes($p + '.new', $b)\n"
			+ "Move-Item -LiteralPath ($p + '.new') -Destination $p -Force\n")
	else:
		body = ("if (-not [IO.File]::Exists($p)) { exit 3 }\n"
			+ "$b = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($p), $e, 'CurrentUser')\n"
			+ "[Console]::Out.Write('AOK:' + [Convert]::ToBase64String($b))\n")
	return ("$ErrorActionPreference = 'Stop'\ntry {\nAdd-Type -AssemblyName System.Security\n"
		+ "$e = [Text.Encoding]::UTF8.GetBytes('%s')\n$p = '%s'\n" % [DPAPI_ENTROPY, path.replace("'", "''")]
		+ body + "exit 0\n} catch { [Console]::Error.Write($_.Exception.Message); exit 1 }\n")


static func _powershell_args(script: String) -> PackedStringArray:
	# -EncodedCommand: the script as base64 of UTF-16LE, so no quoting; it holds no secret
	return PackedStringArray(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand",
		Marshalls.raw_to_base64(script.to_utf16_buffer())])


func _windows_save(account: String, secret: String) -> bool:
	var path := sealed_file(account)
	DirAccess.make_dir_recursive_absolute(path.get_base_dir())
	var p := OS.execute_with_pipe(_powershell(), _powershell_args(_dpapi_script("save", path)), true)
	if p.is_empty():
		return false
	var stdio: FileAccess = p["stdio"]
	stdio.store_string(Marshalls.utf8_to_base64(secret) + "\n")
	stdio.flush()
	var pid: int = p["pid"]
	var t0 := Time.get_ticks_msec()
	while OS.is_process_running(pid):
		if Time.get_ticks_msec() - t0 > 20000:
			OS.kill(pid)
			break
		OS.delay_msec(10)
	var code := OS.get_process_exit_code(pid)
	var err: FileAccess = p["stderr"]
	var said := err.get_as_text().strip_edges() if err != null else ""
	stdio.close()
	if err != null:
		err.close()
	if code != 0:
		push_warning("keychain: cannot keep the sign-in (%d) %s" % [code, said.left(200)])
	return code == 0


func _windows_load(account: String) -> String:
	var path := sealed_file(account)
	if not FileAccess.file_exists(path):
		return ""
	var out := []
	var code := OS.execute(_powershell(), _powershell_args(_dpapi_script("load", path)), out, false)
	var said := String(out[0]) if not out.is_empty() else ""
	var at := said.find("AOK:")   # past anything else PowerShell may have printed
	if code != 0 or at < 0:
		if code != 3:
			push_warning("keychain: cannot read the kept sign-in (%d)" % code)
		return ""
	return Marshalls.base64_to_utf8(said.substr(at + 4).strip_edges())


# --- Android -----------------------------------------------------------------------------------------------------

func _android_save(account: String, secret: String) -> bool:
	_android_lock.lock()
	var sealed := _android_seal(secret.to_utf8_buffer())
	_android_lock.unlock()
	if sealed.is_empty():
		return false
	var path := sealed_file(account)
	DirAccess.make_dir_recursive_absolute(path.get_base_dir())
	# a whole file or none: written beside, then moved over the old one
	var f := FileAccess.open(path + ".new", FileAccess.WRITE)
	if f == null:
		push_warning("keychain: cannot write the sealed sign-in (%s)" % error_string(FileAccess.get_open_error()))
		return false
	f.store_buffer(sealed)
	f.close()
	return DirAccess.rename_absolute(path + ".new", path) == OK


func _android_load(account: String) -> String:
	var path := sealed_file(account)
	if not FileAccess.file_exists(path):
		return ""
	_android_lock.lock()
	var plain := _android_open(FileAccess.get_file_as_bytes(path))
	_android_lock.unlock()
	return plain.get_string_from_utf8()


## Removes this service's key from the Android Keystore: whatever was sealed with it cannot be opened any more (the
## tests remove their own key this way; the app never does).
func forget_key() -> void:
	if OS.get_name() != "Android":
		return
	_android_lock.lock()
	var ks: Variant = _android_key_store()
	if ks != null:
		ks.deleteEntry(service)
		_java_failed(true, "remove the sign-in key")
	_android_lock.unlock()


## The sealed bytes: SEALED_MAGIC, the nonce the Keystore picked, then the secret sealed with AES-GCM (its 16-byte
## tag at the end). Empty when the Keystore refused.
func _android_seal(plain: PackedByteArray) -> PackedByteArray:
	var key: Variant = _android_key(true)
	if key == null:
		return PackedByteArray()
	var cipher: Variant = JavaClassWrapper.wrap("javax.crypto.Cipher").getInstance("AES/GCM/NoPadding")
	if _java_failed(cipher, "seal the sign-in"):
		return PackedByteArray()
	cipher.init(1, key)   # Cipher.ENCRYPT_MODE: the Keystore picks a fresh nonce
	if _java_failed(true, "seal the sign-in"):
		return PackedByteArray()
	var nonce: Variant = cipher.getIV()
	var sealed: Variant = cipher.doFinal(plain)
	if _java_failed(sealed, "seal the sign-in") or not (nonce is PackedByteArray) or not (sealed is PackedByteArray):
		return PackedByteArray()
	if (nonce as PackedByteArray).size() != 12:
		push_warning("keychain: the Keystore gave a %d-byte nonce" % (nonce as PackedByteArray).size())
		return PackedByteArray()
	var out := SEALED_MAGIC.to_ascii_buffer()
	out.append_array(nonce)
	out.append_array(sealed)
	return out


## The secret sealed in `data`, or empty bytes when it cannot be opened: no key (another phone), another key, or the
## bytes changed (the tag does not match).
func _android_open(data: PackedByteArray) -> PackedByteArray:
	if data.size() < 4 + 12 + 16 or data.slice(0, 4).get_string_from_ascii() != SEALED_MAGIC:
		return PackedByteArray()
	var key: Variant = _android_key(false)
	if key == null:
		return PackedByteArray()
	var spec: Variant = JavaClassWrapper.wrap("javax.crypto.spec.GCMParameterSpec").call("GCMParameterSpec", 128,
		data.slice(4, 16))
	var cipher: Variant = JavaClassWrapper.wrap("javax.crypto.Cipher").getInstance("AES/GCM/NoPadding")
	if _java_failed(spec, "open the kept sign-in") or _java_failed(cipher, "open the kept sign-in"):
		return PackedByteArray()
	cipher.init(2, key, spec)   # Cipher.DECRYPT_MODE
	if _java_failed(true, "open the kept sign-in"):
		return PackedByteArray()
	var plain: Variant = cipher.doFinal(data.slice(16))
	if _java_failed(plain, "open the kept sign-in") or not (plain is PackedByteArray):
		return PackedByteArray()
	return plain


## The Android Keystore, loaded; null when it cannot be opened.
static func _android_key_store() -> Variant:
	var ks: Variant = JavaClassWrapper.wrap("java.security.KeyStore").getInstance("AndroidKeyStore")
	if _java_failed(ks, "open the Android Keystore"):
		return null
	ks.load(null)
	if _java_failed(true, "load the Android Keystore"):
		return null
	return ks


## This service's AES-256 key in the Android Keystore (its name is the service), made when `create` and there is
## none yet; null when there is none or the Keystore refused.
func _android_key(create: bool) -> Variant:
	var ks: Variant = _android_key_store()
	if ks == null:
		return null
	if ks.containsAlias(service):
		var entry: Variant = ks.getEntry(service, null)
		if not _java_failed(entry, "read the sign-in key"):
			var key: Variant = entry.getSecretKey()
			if not _java_failed(key, "read the sign-in key"):
				return key
	if not create:
		return null
	# KeyProperties.PURPOSE_ENCRYPT | PURPOSE_DECRYPT; GCM with no padding, as the Keystore asks for AES
	var builder: Variant = JavaClassWrapper.wrap("android.security.keystore.KeyGenParameterSpec$Builder") \
		.call("KeyGenParameterSpec$Builder", service, 3)
	if _java_failed(builder, "describe the sign-in key"):
		return null
	builder.setBlockModes(PackedStringArray(["GCM"]))
	builder.setEncryptionPaddings(PackedStringArray(["NoPadding"]))
	builder.setKeySize(256)
	var spec: Variant = builder.build()
	if _java_failed(spec, "describe the sign-in key"):
		return null
	var generator: Variant = JavaClassWrapper.wrap("javax.crypto.KeyGenerator").getInstance("AES", "AndroidKeyStore")
	if _java_failed(generator, "make the sign-in key"):
		return null
	generator.init(spec)
	if _java_failed(true, "make the sign-in key"):
		return null
	var key: Variant = generator.generateKey()
	if _java_failed(key, "make the sign-in key"):
		return null
	return key


## True (with a warning that names the Java exception, never a secret) when the last Java call threw or gave nothing.
static func _java_failed(got: Variant, what: String) -> bool:
	var e: Variant = JavaClassWrapper.get_exception()
	if e == null and got != null:
		return false
	var why := ""
	if e is JavaObject:
		why = ": " + (e as JavaObject).get_java_class().get_java_class_name()
	push_warning("keychain: cannot %s%s" % [what, why])
	return true


# --- iOS ---------------------------------------------------------------------------------------------------------
# AppleKeychain's static methods give the Keychain's own status codes (OSStatus): 0 is done.

func _apple_save(account: String, secret: String) -> bool:
	var status := int(ClassDB.class_call_static(APPLE_KEYCHAIN, &"save", service, account, secret))
	if status != 0:
		push_warning("keychain: cannot keep the sign-in (iOS Keychain status %d)" % status)
	return status == 0


func _apple_load(account: String) -> String:
	var secret := String(ClassDB.class_call_static(APPLE_KEYCHAIN, &"load", service, account))
	if secret.is_empty():
		var status := int(ClassDB.class_call_static(APPLE_KEYCHAIN, &"status"))
		if status != 0 and status != ERR_SEC_ITEM_NOT_FOUND:
			push_warning("keychain: cannot read the kept sign-in (iOS Keychain status %d)" % status)
	return secret


func _apple_erase(account: String) -> void:
	var status := int(ClassDB.class_call_static(APPLE_KEYCHAIN, &"erase", service, account))
	if status != 0 and status != ERR_SEC_ITEM_NOT_FOUND:
		push_warning("keychain: cannot remove the kept sign-in (iOS Keychain status %d)" % status)


## Characters a token goes into `security -i` with as it is: base64, base64url and JWT letters (no quotes, no
## spaces, nothing the line's parser reads). A first "-" is fine: the token is joined to its option.
static func _token_chars(secret: String) -> bool:
	for ch in secret:
		if not (ch in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~+/="):
			return false
	return true


## Account and service names go on a command line and into `security -i`: only plain URL characters.
static func _plain(account: String) -> bool:
	if account.is_empty() or account.length() > 512:
		return false
	for ch in account:
		if not (ch in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:/._-[]"):
			return false
	return true
