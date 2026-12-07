// AppleKeychain: the iOS Keychain for Agent Office's sign-in, as a small Godot extension (GDExtension) written in C
// against Godot's own gdextension_interface.h only (no godot-cpp), so it builds in seconds.
//
// It adds one class with static methods, which GDScript calls through ClassDB.class_call_static (the class exists
// only in builds that carry the extension: iOS):
//   AppleKeychain.save(service, account, secret) -> int    an OSStatus: 0 when the secret is kept
//   AppleKeychain.load(service, account) -> String          "" when there is none; status() then says why
//   AppleKeychain.erase(service, account) -> int            0, or -25300 (errSecItemNotFound) when there was none
//   AppleKeychain.status() -> int                           the OSStatus of this thread's last load
// Each secret is a generic password (service, account), kept with kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly:
// it can be read once the phone has been unlocked after a start, and it stays on this device (a backup restored on
// another phone has no copy, so the person signs in again there, as on Android).
//
// Built by build.sh, next to this file. -DAPPLE_KEYCHAIN_MEMORY builds a stand-in that keeps the secrets in memory
// instead, for checking the Godot side on a Mac (the Keychain there needs a signed app).
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#include "gdextension_interface.h"

#ifdef APPLE_KEYCHAIN_MEMORY
#include <pthread.h>
#else
#include <CoreFoundation/CoreFoundation.h>
#include <Security/Security.h>
#endif

#define EXPORT __attribute__((visibility("default")))
#define ERR_ITEM_NOT_FOUND (-25300)   // errSecItemNotFound
#define ERR_PARAM (-50)               // errSecParam

// Godot's String and StringName are one pointer each (extension_api.json: builtin_class_sizes)
typedef struct { void *p; } GString;
typedef struct { void *p; } GStringName;

static GDExtensionClassLibraryPtr library;
static GDExtensionInterfaceStringNewWithUtf8CharsAndLen2 string_new_utf8;
static GDExtensionInterfaceStringToUtf8Chars string_to_utf8;
static GDExtensionInterfaceStringNameNewWithUtf8Chars string_name_new;
static GDExtensionInterfaceVariantGetType variant_get_type;
static GDExtensionTypeFromVariantConstructorFunc string_from_variant;
static GDExtensionVariantFromTypeConstructorFunc variant_from_string;
static GDExtensionVariantFromTypeConstructorFunc variant_from_int;
static GDExtensionPtrDestructor string_destroy;
static GDExtensionPtrDestructor string_name_destroy;
static GDExtensionInterfaceClassdbRegisterExtensionClass6 register_class;
static GDExtensionInterfaceClassdbRegisterExtensionClassMethod register_method;
static GDExtensionInterfaceClassdbUnregisterExtensionClass unregister_class;

static _Thread_local int64_t last_status = 0;

// --- the store ----------------------------------------------------------------------------------------------------

#ifdef APPLE_KEYCHAIN_MEMORY

typedef struct Item { char *service, *account, *secret; struct Item *next; } Item;
static Item *items;
static pthread_mutex_t items_lock = PTHREAD_MUTEX_INITIALIZER;

static Item **find(const char *service, const char *account) {
	Item **at = &items;
	while (*at && (strcmp((*at)->service, service) != 0 || strcmp((*at)->account, account) != 0)) {
		at = &(*at)->next;
	}
	return at;
}

static int64_t store_save(const char *service, const char *account, const char *secret) {
	pthread_mutex_lock(&items_lock);
	Item **at = find(service, account);
	if (*at) {
		free((*at)->secret);
	} else {
		*at = calloc(1, sizeof(Item));
		(*at)->service = strdup(service);
		(*at)->account = strdup(account);
	}
	(*at)->secret = strdup(secret);
	pthread_mutex_unlock(&items_lock);
	return 0;
}

static int64_t store_load(const char *service, const char *account, char **r_text) {
	pthread_mutex_lock(&items_lock);
	Item **at = find(service, account);
	int64_t st = *at ? 0 : ERR_ITEM_NOT_FOUND;
	if (*at) {
		*r_text = strdup((*at)->secret);
	}
	pthread_mutex_unlock(&items_lock);
	return st;
}

static int64_t store_erase(const char *service, const char *account) {
	pthread_mutex_lock(&items_lock);
	Item **at = find(service, account);
	int64_t st = *at ? 0 : ERR_ITEM_NOT_FOUND;
	if (*at) {
		Item *gone = *at;
		*at = gone->next;
		free(gone->service);
		free(gone->account);
		free(gone->secret);
		free(gone);
	}
	pthread_mutex_unlock(&items_lock);
	return st;
}

#else

// The query that names one item: a generic password, by service and account.
static CFMutableDictionaryRef item_query(const char *service, const char *account) {
	CFMutableDictionaryRef q = CFDictionaryCreateMutable(kCFAllocatorDefault, 0, &kCFTypeDictionaryKeyCallBacks,
			&kCFTypeDictionaryValueCallBacks);
	CFStringRef s = CFStringCreateWithCString(kCFAllocatorDefault, service, kCFStringEncodingUTF8);
	CFStringRef a = CFStringCreateWithCString(kCFAllocatorDefault, account, kCFStringEncodingUTF8);
	CFDictionarySetValue(q, kSecClass, kSecClassGenericPassword);
	if (s) {
		CFDictionarySetValue(q, kSecAttrService, s);
		CFRelease(s);
	}
	if (a) {
		CFDictionarySetValue(q, kSecAttrAccount, a);
		CFRelease(a);
	}
	return q;
}

static int64_t store_save(const char *service, const char *account, const char *secret) {
	CFMutableDictionaryRef q = item_query(service, account);
	CFDataRef data = CFDataCreate(kCFAllocatorDefault, (const UInt8 *)secret, (CFIndex)strlen(secret));
	CFMutableDictionaryRef set = CFDictionaryCreateMutable(kCFAllocatorDefault, 0, &kCFTypeDictionaryKeyCallBacks,
			&kCFTypeDictionaryValueCallBacks);
	CFDictionarySetValue(set, kSecValueData, data);
	CFDictionarySetValue(set, kSecAttrAccessible, kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly);
	OSStatus st = SecItemUpdate(q, set);
	if (st == errSecItemNotFound) {
		CFDictionarySetValue(q, kSecValueData, data);
		CFDictionarySetValue(q, kSecAttrAccessible, kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly);
		st = SecItemAdd(q, NULL);
	}
	CFRelease(set);
	CFRelease(data);
	CFRelease(q);
	return st;
}

static int64_t store_load(const char *service, const char *account, char **r_text) {
	CFMutableDictionaryRef q = item_query(service, account);
	CFDictionarySetValue(q, kSecReturnData, kCFBooleanTrue);
	CFDictionarySetValue(q, kSecMatchLimit, kSecMatchLimitOne);
	CFTypeRef out = NULL;
	OSStatus st = SecItemCopyMatching(q, &out);
	CFRelease(q);
	if (st == errSecSuccess && out != NULL && CFGetTypeID(out) == CFDataGetTypeID()) {
		CFIndex n = CFDataGetLength((CFDataRef)out);
		*r_text = malloc((size_t)n + 1);
		memcpy(*r_text, CFDataGetBytePtr((CFDataRef)out), (size_t)n);
		(*r_text)[n] = '\0';
	}
	if (out != NULL) {
		CFRelease(out);
	}
	return st;
}

static int64_t store_erase(const char *service, const char *account) {
	CFMutableDictionaryRef q = item_query(service, account);
	OSStatus st = SecItemDelete(q);
	CFRelease(q);
	return st;
}

#endif

// --- the methods --------------------------------------------------------------------------------------------------

typedef enum { M_SAVE, M_LOAD, M_ERASE, M_STATUS, M_COUNT } Method;
static const char *const METHOD_NAMES[M_COUNT] = { "save", "load", "erase", "status" };
static const int METHOD_ARGS[M_COUNT] = { 3, 2, 2, 0 };
static const char *const ARG_NAMES[M_COUNT][3] = {
	{ "service", "account", "secret" }, { "service", "account", NULL }, { "service", "account", NULL }, { NULL } };

// A Godot String as UTF-8, malloc'd; the caller frees it.
static char *utf8_of(const void *str) {
	GDExtensionInt n = string_to_utf8(str, NULL, 0);
	char *out = malloc((size_t)n + 1);
	string_to_utf8(str, out, n);
	out[n] = '\0';
	return out;
}

// Runs a method on UTF-8 arguments: its int result, or (load) the text in *r_text.
static int64_t run(Method m, char **args, char **r_text) {
	if (m == M_STATUS) {
		return last_status;
	}
	int64_t code;
	if (args[0][0] == '\0' || args[1][0] == '\0') {
		code = ERR_PARAM;   // a service and an account are never empty
	} else if (m == M_SAVE) {
		code = store_save(args[0], args[1], args[2]);
	} else if (m == M_LOAD) {
		code = store_load(args[0], args[1], r_text);
	} else {
		code = store_erase(args[0], args[1]);
	}
	if (m == M_LOAD) {
		last_status = code;
	}
	return code;
}

static void method_call(void *userdata, GDExtensionClassInstancePtr instance, const GDExtensionConstVariantPtr *args,
		GDExtensionInt argc, GDExtensionVariantPtr r_return, GDExtensionCallError *r_error) {
	(void)instance;
	Method m = (Method)(intptr_t)userdata;
	if (argc != METHOD_ARGS[m]) {
		r_error->error = argc < METHOD_ARGS[m] ? GDEXTENSION_CALL_ERROR_TOO_FEW_ARGUMENTS : GDEXTENSION_CALL_ERROR_TOO_MANY_ARGUMENTS;
		r_error->expected = METHOD_ARGS[m];
		return;
	}
	for (int i = 0; i < argc; i++) {
		if (variant_get_type(args[i]) != GDEXTENSION_VARIANT_TYPE_STRING) {
			r_error->error = GDEXTENSION_CALL_ERROR_INVALID_ARGUMENT;
			r_error->argument = i;
			r_error->expected = GDEXTENSION_VARIANT_TYPE_STRING;
			return;
		}
	}
	char *text[3] = { NULL, NULL, NULL };
	for (int i = 0; i < argc; i++) {
		GString s;
		string_from_variant(&s, (GDExtensionVariantPtr)args[i]);
		text[i] = utf8_of(&s);
		string_destroy(&s);
	}
	char *out = NULL;
	int64_t code = run(m, text, &out);
	if (m == M_LOAD) {
		GString s;
		string_new_utf8(&s, out ? out : "", out ? (GDExtensionInt)strlen(out) : 0);
		variant_from_string(r_return, &s);
		string_destroy(&s);
	} else {
		variant_from_int(r_return, &code);
	}
	r_error->error = GDEXTENSION_CALL_OK;
	if (out) {
		memset(out, 0, strlen(out));
		free(out);
	}
	for (int i = 0; i < argc; i++) {
		memset(text[i], 0, strlen(text[i]));
		free(text[i]);
	}
}

static void method_ptrcall(void *userdata, GDExtensionClassInstancePtr instance, const GDExtensionConstTypePtr *args,
		GDExtensionTypePtr r_return) {
	(void)instance;
	Method m = (Method)(intptr_t)userdata;
	char *text[3] = { NULL, NULL, NULL };
	for (int i = 0; i < METHOD_ARGS[m]; i++) {
		text[i] = utf8_of(args[i]);
	}
	char *out = NULL;
	int64_t code = run(m, text, &out);
	if (m == M_LOAD) {
		string_destroy(r_return);
		string_new_utf8(r_return, out ? out : "", out ? (GDExtensionInt)strlen(out) : 0);
	} else {
		*(int64_t *)r_return = code;
	}
	if (out) {
		memset(out, 0, strlen(out));
		free(out);
	}
	for (int i = 0; i < METHOD_ARGS[m]; i++) {
		memset(text[i], 0, strlen(text[i]));
		free(text[i]);
	}
}

// --- registration -------------------------------------------------------------------------------------------------

static GStringName class_name;

static void free_instance(void *class_userdata, GDExtensionClassInstancePtr instance) {
	(void)class_userdata;
	(void)instance;   // abstract: never made
}

static GDExtensionPropertyInfo property(GDExtensionVariantType type, GStringName *name, GStringName *no_class, GString *no_hint) {
	GDExtensionPropertyInfo p = { type, name, no_class, 0, no_hint, 6 /* PROPERTY_USAGE_DEFAULT */ };
	return p;
}

static void initialize(void *userdata, GDExtensionInitializationLevel level) {
	(void)userdata;
	if (level != GDEXTENSION_INITIALIZATION_SCENE) {
		return;
	}
	GStringName parent, no_class;
	GString no_hint;
	string_name_new(&class_name, "AppleKeychain");
	string_name_new(&parent, "Object");
	string_name_new(&no_class, "");
	string_new_utf8(&no_hint, "", 0);

	GDExtensionClassCreationInfo6 info;
	memset(&info, 0, sizeof(info));
	info.is_abstract = 1;
	info.is_exposed = 1;
	info.is_runtime = 0;
	info.free_instance_func = free_instance;
	register_class(library, &class_name, &parent, &info);

	for (int m = 0; m < M_COUNT; m++) {
		GStringName method_name, arg_names[3];
		string_name_new(&method_name, METHOD_NAMES[m]);
		GDExtensionPropertyInfo args[3];
		GDExtensionClassMethodArgumentMetadata args_meta[3] = { 0, 0, 0 };
		for (int i = 0; i < METHOD_ARGS[m]; i++) {
			string_name_new(&arg_names[i], ARG_NAMES[m][i]);
			args[i] = property(GDEXTENSION_VARIANT_TYPE_STRING, &arg_names[i], &no_class, &no_hint);
		}
		GStringName ret_name;
		string_name_new(&ret_name, "");
		GDExtensionPropertyInfo ret = property(m == M_LOAD ? GDEXTENSION_VARIANT_TYPE_STRING : GDEXTENSION_VARIANT_TYPE_INT,
				&ret_name, &no_class, &no_hint);

		GDExtensionClassMethodInfo mi;
		memset(&mi, 0, sizeof(mi));
		mi.name = &method_name;
		mi.method_userdata = (void *)(intptr_t)m;
		mi.call_func = method_call;
		mi.ptrcall_func = method_ptrcall;
		mi.method_flags = GDEXTENSION_METHOD_FLAG_NORMAL | GDEXTENSION_METHOD_FLAG_STATIC;
		mi.has_return_value = 1;
		mi.return_value_info = &ret;
		mi.return_value_metadata = m == M_LOAD ? GDEXTENSION_METHOD_ARGUMENT_METADATA_NONE : GDEXTENSION_METHOD_ARGUMENT_METADATA_INT_IS_INT64;
		mi.argument_count = (uint32_t)METHOD_ARGS[m];
		mi.arguments_info = METHOD_ARGS[m] ? args : NULL;
		mi.arguments_metadata = METHOD_ARGS[m] ? args_meta : NULL;
		register_method(library, &class_name, &mi);

		string_name_destroy(&method_name);
		string_name_destroy(&ret_name);
		for (int i = 0; i < METHOD_ARGS[m]; i++) {
			string_name_destroy(&arg_names[i]);
		}
	}
	string_name_destroy(&parent);
	string_name_destroy(&no_class);
	string_destroy(&no_hint);
}

static void deinitialize(void *userdata, GDExtensionInitializationLevel level) {
	(void)userdata;
	if (level != GDEXTENSION_INITIALIZATION_SCENE) {
		return;
	}
	unregister_class(library, &class_name);
	string_name_destroy(&class_name);
}

EXPORT GDExtensionBool apple_keychain_init(GDExtensionInterfaceGetProcAddress get_proc, GDExtensionClassLibraryPtr p_library,
		GDExtensionInitialization *r_initialization) {
	library = p_library;
#define PROC(type, name) ((type)(void *)get_proc(name))
	string_new_utf8 = PROC(GDExtensionInterfaceStringNewWithUtf8CharsAndLen2, "string_new_with_utf8_chars_and_len2");
	string_to_utf8 = PROC(GDExtensionInterfaceStringToUtf8Chars, "string_to_utf8_chars");
	string_name_new = PROC(GDExtensionInterfaceStringNameNewWithUtf8Chars, "string_name_new_with_utf8_chars");
	variant_get_type = PROC(GDExtensionInterfaceVariantGetType, "variant_get_type");
	register_class = PROC(GDExtensionInterfaceClassdbRegisterExtensionClass6, "classdb_register_extension_class6");
	register_method = PROC(GDExtensionInterfaceClassdbRegisterExtensionClassMethod, "classdb_register_extension_class_method");
	unregister_class = PROC(GDExtensionInterfaceClassdbUnregisterExtensionClass, "classdb_unregister_extension_class");
	GDExtensionInterfaceGetVariantToTypeConstructor to_type =
			PROC(GDExtensionInterfaceGetVariantToTypeConstructor, "get_variant_to_type_constructor");
	GDExtensionInterfaceGetVariantFromTypeConstructor from_type =
			PROC(GDExtensionInterfaceGetVariantFromTypeConstructor, "get_variant_from_type_constructor");
	GDExtensionInterfaceVariantGetPtrDestructor destructor =
			PROC(GDExtensionInterfaceVariantGetPtrDestructor, "variant_get_ptr_destructor");
	if (!string_new_utf8 || !string_to_utf8 || !string_name_new || !variant_get_type || !register_class ||
			!register_method || !unregister_class || !to_type || !from_type || !destructor) {
		return 0;
	}
	string_from_variant = to_type(GDEXTENSION_VARIANT_TYPE_STRING);
	variant_from_string = from_type(GDEXTENSION_VARIANT_TYPE_STRING);
	variant_from_int = from_type(GDEXTENSION_VARIANT_TYPE_INT);
	string_destroy = destructor(GDEXTENSION_VARIANT_TYPE_STRING);
	string_name_destroy = destructor(GDEXTENSION_VARIANT_TYPE_STRING_NAME);

	r_initialization->minimum_initialization_level = GDEXTENSION_INITIALIZATION_SCENE;
	r_initialization->userdata = NULL;
	r_initialization->initialize = initialize;
	r_initialization->deinitialize = deinitialize;
	return 1;
}
