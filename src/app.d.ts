// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}

	interface Window {
		APP_CONFIG?: Record<string, string>;
		__ENV__?: Record<string, string>;
		AMap?: any;
		_AMapSecurityConfig?: { securityJsCode: string };
		turnstile?: any;
	}
}

export {};
