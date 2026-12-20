<script>
  import { onMount } from 'svelte';

  let error = $state('');

  function b64url(buf) {
    return btoa(String.fromCharCode(...new Uint8Array(buf)))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function genVerifier() {
    const b = new Uint8Array(32);
    crypto.getRandomValues(b);
    return b64url(b);
  }
  async function genChallenge(verifier) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    return b64url(hash);
  }

  onMount(async () => {
    try {
      // 记住触发登录的页面：显式 ?redirect= 优先，其次同源 referrer；登录后回到原页而非一律 /dashboard
      const returnTo = (() => {
        const q = new URLSearchParams(window.location.search).get('redirect');
        if (q && q.startsWith('/') && !q.startsWith('//')) return q;
        try {
          const ref = new URL(document.referrer);
          if (ref.origin === window.location.origin) {
            const rp = ref.pathname + ref.search;
            if (rp && rp !== window.location.pathname + window.location.search) return rp;
          }
        } catch (e) {}
        return '';
      })();
      if (returnTo) sessionStorage.setItem('oauth_return_to', returnTo);
      // 弹窗登录模式：登录成功后由回调关闭弹窗并通知主窗口
      if (new URLSearchParams(window.location.search).get('popup') === '1') {
        sessionStorage.setItem('oauth_popup', '1');
      }

      const supabaseUrl = (window.APP_CONFIG?.SUPABASE_URL || '').replace(/\/$/, '');
      const clientId = window.APP_CONFIG?.OAUTH_CLIENT_ID || '';
      if (!supabaseUrl) { error = '系统未配置 Supabase'; return; }
      if (!clientId) { error = '系统未配置 OAuth 客户端 ID'; return; }

      // 1. 生成 PKCE
      const verifier = genVerifier();
      const challenge = await genChallenge(verifier);
      const state = genVerifier();

      // 2. 存 verifier 和 state（callback 时用）
      sessionStorage.setItem('pkce_verifier', verifier);
      sessionStorage.setItem('oauth_state', state);

      // 3. 跳转 Supabase 授权端点
      const redirectUri = window.location.origin + '/oauth/callback';
      const url = new URL(supabaseUrl + '/auth/v1/oauth/authorize');
      url.searchParams.set('client_id', clientId);
      url.searchParams.set('redirect_uri', redirectUri);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('code_challenge', challenge);
      url.searchParams.set('code_challenge_method', 'S256');
      url.searchParams.set('state', state);
      url.searchParams.set('scope', 'openid email profile');

      window.location.replace(url.toString());
    } catch (e) {
      error = '跳转失败: ' + (e.message || e);
    }
  });
</script>

<div class="flex min-h-[calc(100vh-4rem)] items-center justify-center">
  {#if error}
    <p class="text-destructive">{error}</p>
  {:else}
    <p class="text-muted-foreground">请稍后...</p>
  {/if}
</div>
