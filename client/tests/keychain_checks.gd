extends RefCounted
## The kept sign-in's checks (Keychain), under a service of their own, never a person's sign-in: on macOS in a
## keychain file of their own in the temporary folder, never the login keychain; on Windows in files of their own;
## on Android with a Keystore key of their own, removed at the end; on iOS in the app's own Keychain items. test_net.gd
## runs them on a computer and on_device.gd on a phone.

var checks := 0
var failed := 0


func _eq(got: Variant, want: Variant, what: String) -> void:
	checks += 1
	if typeof(got) != typeof(want) or got != want:
		failed += 1
		printerr("FAIL %s: got %s, want %s" % [what, var_to_str(got), var_to_str(want)])


func _ok(cond: bool, what: String) -> void:
	_eq(cond, true, what)


## Waits until the store has done what keep() and forget() asked for.
func _done() -> void:
	var t0 := Time.get_ticks_msec()
	while not AppQuit.busy().is_empty() and Time.get_ticks_msec() - t0 < 30000:
		OS.delay_msec(2)


func run() -> void:
	var k := Keychain.new()
	if not k.available():
		print("keychain: none on %s: skipped" % OS.get_name())
		return
	k.service = "agent-office-test-%d" % (randi() % 1000000)   # never a person's own sign-in
	var path := ""
	var mac := OS.get_name() == "macOS" and not Keychain.apple_keychain   # macOS's security tool
	if mac:
		var tmp := OS.get_environment("TMPDIR")
		if tmp.is_empty():
			tmp = "/tmp"
		path = tmp.path_join("agent-office-test-%d.keychain-db" % (randi() % 1000000))
		var pw := Crypto.new().generate_random_bytes(12).hex_encode()
		if OS.execute(Keychain.SECURITY, ["create-keychain", "-p", pw, path]) != 0:
			_ok(false, "keychain: cannot make a test keychain")
			return
		OS.execute(Keychain.SECURITY, ["set-keychain-settings", path])
		OS.execute(Keychain.SECURITY, ["unlock-keychain", "-p", pw, path])
		k.keychain_path = path   # never the login keychain
	var office := "https://office.example.com"
	var t0 := Time.get_ticks_msec()
	_ok(k.save(office, "rt-1"), "keychain: save")
	_eq(k.load(office), "rt-1", "keychain: load")
	print("keychain: save and load on %s: %d ms" % [OS.get_name(), Time.get_ticks_msec() - t0])
	_ok(k.save(office, "rt-2"), "keychain: save again")
	_eq(k.load(office), "rt-2", "keychain: the new one replaces the old one")
	var odd := "a b\"c'd$e\\f;g%h"   # refresh tokens are printable ASCII (RFC 6749, VSCHAR)
	_ok(k.save("http://127.0.0.1:8480", odd), "keychain: save a secret with quotes and spaces")
	_eq(k.load("http://127.0.0.1:8480"), odd, "keychain: it comes back as it was")
	# a long refresh token (some providers send 1-3 KB), in token letters
	var long := Marshalls.raw_to_base64(Crypto.new().generate_random_bytes(2700)).replace("+", "-").replace("/", "_")
	_ok(k.save("http://127.0.0.1:8481", long), "keychain: save a 3.6 KB token")
	_eq(k.load("http://127.0.0.1:8481"), long, "keychain: the 3.6 KB token comes back")
	_ok(k.save("http://127.0.0.1:8481", "-starts-with-a-dash"), "keychain: a token with a first dash")
	_eq(k.load("http://127.0.0.1:8481"), "-starts-with-a-dash", "keychain: the token with a first dash comes back")
	# a base64url token starts with "-" one time in 64 (this one did, now and then, and was refused as too long)
	var dashed := "-" + long.substr(1)
	_ok(k.save("http://127.0.0.1:8481", dashed), "keychain: save a 3.6 KB token with a first dash")
	_eq(k.load("http://127.0.0.1:8481"), dashed, "keychain: the 3.6 KB token with a first dash comes back")
	if mac:
		_ok(not k.save("http://127.0.0.1:8482", long + long), "keychain: a 7 KB token is refused whole (macOS's line limit)")
		_eq(k.load("http://127.0.0.1:8482"), "", "keychain: nothing half kept")
	_eq(k.load("https://other.example.com"), "", "keychain: nothing for another office")
	_ok(not k.save("https://office.example.com/a b", "x"), "keychain: an account with a space is refused")
	_ok(not k.save("https://office.example.com\n-x", "x"), "keychain: an account with a line break is refused")
	var other := Keychain.new()
	other.keychain_path = path
	_eq(other.load(office), "", "keychain: another service does not see it")
	# signed out while the sign-in is still being written (some tens of milliseconds, on Windows about a second)
	k.keep(office, "rt-3")
	OS.delay_msec(20)
	k.forget(office)
	_eq(k.kept(office), "", "keychain: signed out while the sign-in is written: nothing is kept from then on")
	_done()
	_eq(k.load(office), "", "keychain: signed out while the sign-in is written: the write does not come after it")
	k.keep(office, "rt-4")
	k.keep(office, "rt-5")
	_eq(k.kept(office), "rt-5", "keychain: the newest sign-in counts at once")
	_done()
	_eq(k.load(office), "rt-5", "keychain: the newest sign-in is the one that stays")
	for a: String in [office, "http://127.0.0.1:8480", "http://127.0.0.1:8481"]:
		k.erase(a)
	_eq(k.load(office), "", "keychain: erase")
	if OS.get_name() == "Windows" or OS.get_name() == "Android":
		var f := k.sealed_file(office)
		_ok(not FileAccess.file_exists(f), "keychain: erase removes the encrypted file")
		_ok(f.begins_with(OS.get_user_data_dir()) and not f.contains("office.example.com"),
			"keychain: the file is in the app's data folder, named by a hash")
	if OS.get_name() == "Android":
		_android_sealed(k)
	if Keychain.apple_keychain:
		_apple(k)
	if mac:
		OS.execute(Keychain.SECURITY, ["delete-keychain", path])
		_ok(not FileAccess.file_exists(path), "keychain: the test keychain is gone")


## Android: what the sealed file holds, and what happens when it changes or the key is gone.
func _android_sealed(k: Keychain) -> void:
	var office := "https://sealed.example.com"
	var secret := "rt-sealed-%d" % (randi() % 1000000)
	_ok(k.save(office, secret), "keychain (Android): save")
	var f := k.sealed_file(office)
	var bytes := FileAccess.get_file_as_bytes(f)
	_ok(bytes.size() == 4 + 12 + secret.length() + 16, "keychain (Android): the file is the magic, a nonce, the sealed secret and its tag")
	_ok(not bytes.get_string_from_ascii().contains(secret), "keychain (Android): the secret is not in the file as it is")
	_ok(k.save(office, secret), "keychain (Android): save the same secret again")
	_ok(FileAccess.get_file_as_bytes(f).slice(4, 16) != bytes.slice(4, 16), "keychain (Android): each save has a new nonce")
	var fresh := Keychain.new()
	fresh.service = k.service
	_eq(fresh.load(office), secret, "keychain (Android): another Keychain object opens it (the key is the Keystore's)")
	var changed := FileAccess.get_file_as_bytes(f)
	changed[20] ^= 1
	var w := FileAccess.open(f, FileAccess.WRITE)
	w.store_buffer(changed)
	w.close()
	_eq(k.load(office), "", "keychain (Android): a changed byte: nothing comes back")
	_ok(k.save(office, secret), "keychain (Android): save after a change")
	_eq(k.load(office), secret, "keychain (Android): it opens again")
	k.forget_key()
	_eq(k.load(office), "", "keychain (Android): the key gone (a backup on another phone): nothing comes back")
	_ok(k.save(office, secret), "keychain (Android): a new key is made for the next save")
	_eq(k.load(office), secret, "keychain (Android): and it opens")
	k.erase(office)
	k.forget_key()
	_ok(not FileAccess.file_exists(f), "keychain (Android): erased")


## iOS (AppleKeychain): the Keychain itself keeps the secret, with no line limit and nothing in the app's files.
func _apple(k: Keychain) -> void:
	var office := "https://apple.example.com"
	var long := Marshalls.raw_to_base64(Crypto.new().generate_random_bytes(5400)).replace("+", "-").replace("/", "_")
	_ok(k.save(office, long), "keychain (iOS): save a 7 KB token (no line limit)")
	var fresh := Keychain.new()
	fresh.service = k.service
	_eq(fresh.load(office), long, "keychain (iOS): another Keychain object reads it (the Keychain keeps it)")
	_ok(not DirAccess.dir_exists_absolute(OS.get_user_data_dir().path_join("sign-in")),
		"keychain (iOS): nothing in the app's data folder")
	k.erase(office)
	_eq(k.load(office), "", "keychain (iOS): erased")
	_eq(int(ClassDB.class_call_static(Keychain.APPLE_KEYCHAIN, &"status")), Keychain.ERR_SEC_ITEM_NOT_FOUND,
		"keychain (iOS): the Keychain says there is none")
	k.erase(office)   # a second erase is no error
