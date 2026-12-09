// ── Estado ──────────────────────────────────────────────
        let supabase = null;
        let abaAtual = 'login';

        // ── Inicialização ────────────────────────────────────────
        (async function init() {
            try {
                const resp = await fetch('/api/config');
                if (!resp.ok) throw new Error('Config indisponível');
                const cfg = await resp.json();

                if (cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase) {
                    supabase = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);

                    // Se já está logado, redireciona
                    const { data: { session } } = await supabase.auth.getSession();
                    if (session) {
                        redirecionarAposLogin();
                        return;
                    }

                    // Captura callback OAuth (hash com access_token)
                    if (window.location.hash.includes('access_token')) {
                        const { data: { session: s } } = await supabase.auth.getSession();
                        if (s) { redirecionarAposLogin(); return; }
                    }

                    if (window.location.hash === '#cadastro') {
                        trocarAba('cadastro');
                    }
                } else {
                    mostrarAlerta('Supabase não configurado. Defina SUPABASE_URL e SUPABASE_ANON_KEY no arquivo .env.', 'erro');
                    desabilitarFormularios();
                }
            } catch (e) {
                console.warn('Erro ao carregar configuração:', e);
                mostrarAlerta('Não foi possível conectar ao servidor. Verifique se a aplicação está rodando.', 'erro');
                desabilitarFormularios();
            }
        })();

        // ── Redirecionar após login ──────────────────────────────
        function redirecionarAposLogin() {
            const destino = sessionStorage.getItem('login_redirect') || 'index.html';
            sessionStorage.removeItem('login_redirect');
            window.location.href = destino;
        }

        // ── Trocar aba ───────────────────────────────────────────
        function trocarAba(aba) {
            abaAtual = aba;
            limparAlerta();

            const tabLogin    = document.getElementById('tab-login');
            const tabCadastro = document.getElementById('tab-cadastro');
            const painelLogin    = document.getElementById('painel-login');
            const painelCadastro = document.getElementById('painel-cadastro');

            if (aba === 'login') {
                tabLogin.classList.add('is-active');
                tabLogin.setAttribute('aria-selected', 'true');
                tabCadastro.classList.remove('is-active');
                tabCadastro.setAttribute('aria-selected', 'false');
                painelLogin.hidden    = false;
                painelCadastro.hidden = true;
                document.getElementById('login-email')?.focus();
            } else {
                tabCadastro.classList.add('is-active');
                tabCadastro.setAttribute('aria-selected', 'true');
                tabLogin.classList.remove('is-active');
                tabLogin.setAttribute('aria-selected', 'false');
                painelCadastro.hidden = false;
                painelLogin.hidden    = true;
                document.getElementById('cadastro-email')?.focus();
            }
        }

        // ── Alerta ───────────────────────────────────────────────
        function mostrarAlerta(msg, tipo = 'erro') {
            const el = document.getElementById('alerta');
            el.textContent = msg;
            el.className = `login-alerta is-visible alerta-${tipo}`;
            el.scrollIntoView({ block: 'nearest' });
        }

        function limparAlerta() {
            const el = document.getElementById('alerta');
            el.className = 'login-alerta';
            el.textContent = '';
        }

        // ── Spinner ──────────────────────────────────────────────
        function setLoading(btnId, spinId, loading) {
            const btn  = document.getElementById(btnId);
            const spin = document.getElementById(spinId);
            if (btn)  btn.disabled = loading;
            if (spin) spin.style.display = loading ? 'block' : 'none';
        }

        // ── Desabilitar formulários (sem config) ─────────────────
        function desabilitarFormularios() {
            document.querySelectorAll('button, input').forEach(el => el.disabled = true);
        }

        // ── Mostrar/ocultar senha ────────────────────────────────
        function toggleSenha(inputId, btn) {
            const input = document.getElementById(inputId);
            const icon  = btn.querySelector('i');
            if (!input) return;
            if (input.type === 'password') {
                input.type = 'text';
                icon.className = 'fi fi-rr-eye-crossed';
            } else {
                input.type = 'password';
                icon.className = 'fi fi-rr-eye';
            }
        }

        // ── Login com e-mail / senha ─────────────────────────────
        async function submeterLogin(event) {
            event.preventDefault();
            if (!supabase) { mostrarAlerta('Supabase não inicializado.'); return; }

            const email  = document.getElementById('login-email').value.trim();
            const senha  = document.getElementById('login-senha').value;

            if (!email || !senha) {
                mostrarAlerta('Preencha todos os campos.');
                return;
            }

            limparAlerta();
            setLoading('btn-login', 'spin-login', true);

            try {
                const { data, error } = await supabase.auth.signInWithPassword({ email, password: senha });

                if (error) {
                    const msg = traduzirErro(error);
                    mostrarAlerta(msg);
                    return;
                }

                redirecionarAposLogin();
            } catch (e) {
                mostrarAlerta(`Erro inesperado: ${e.message}`);
            } finally {
                setLoading('btn-login', 'spin-login', false);
            }
        }

        // ── Cadastro com e-mail / senha ──────────────────────────
        async function submeterCadastro(event) {
            event.preventDefault();
            if (!supabase) { mostrarAlerta('Supabase não inicializado.'); return; }

            const email     = document.getElementById('cadastro-email').value.trim();
            const senha     = document.getElementById('cadastro-senha').value;
            const confirmar = document.getElementById('cadastro-confirmar').value;

            if (!email || !senha || !confirmar) {
                mostrarAlerta('Preencha todos os campos.');
                return;
            }

            if (senha !== confirmar) {
                mostrarAlerta('As senhas não coincidem. Tente novamente.');
                document.getElementById('cadastro-confirmar').focus();
                return;
            }

            if (senha.length < 6) {
                mostrarAlerta('A senha deve ter pelo menos 6 caracteres.');
                return;
            }

            limparAlerta();
            setLoading('btn-cadastro', 'spin-cadastro', true);

            try {
                const { data, error } = await supabase.auth.signUp({ email, password: senha });

                if (error) {
                    mostrarAlerta(traduzirErro(error));
                    return;
                }

                // Se o Supabase exige confirmação de e-mail (identities vazio)
                if (!data.session) {
                    mostrarAlerta(
                        '✅ Conta criada! Verifique seu e-mail para confirmar o cadastro antes de entrar.',
                        'sucesso'
                    );
                    document.getElementById('form-cadastro').reset();
                } else {
                    // Confirmação automática desativada no projeto → login direto
                    redirecionarAposLogin();
                }
            } catch (e) {
                mostrarAlerta(`Erro inesperado: ${e.message}`);
            } finally {
                setLoading('btn-cadastro', 'spin-cadastro', false);
            }
        }

        // ── OAuth (GitHub / Google) ──────────────────────────────
        async function loginOAuth(provider) {
            if (!supabase) {
                mostrarAlerta('Supabase não configurado. Defina as variáveis no arquivo .env.');
                return;
            }

            limparAlerta();

            // Desabilita todos os botões OAuth para evitar clique duplo
            document.querySelectorAll('.btn-oauth').forEach(b => b.disabled = true);

            try {
                const { error } = await supabase.auth.signInWithOAuth({
                    provider,
                    options: {
                        redirectTo: window.location.origin + '/login.html',
                    },
                });

                if (error) {
                    mostrarAlerta(`Falha ao conectar com ${provider}: ${traduzirErro(error)}`);
                    document.querySelectorAll('.btn-oauth').forEach(b => b.disabled = false);
                }
                // Se OK, o Supabase redireciona para o provedor automaticamente
            } catch (e) {
                mostrarAlerta(`Erro ao iniciar login com ${provider}: ${e.message}`);
                document.querySelectorAll('.btn-oauth').forEach(b => b.disabled = false);
            }
        }

        // ── Esqueceu a senha ─────────────────────────────────────
        async function esqueceuSenha(event) {
            event.preventDefault();
            if (!supabase) { mostrarAlerta('Supabase não configurado.'); return; }

            const email = document.getElementById('login-email').value.trim();
            if (!email) {
                mostrarAlerta('Digite seu e-mail no campo acima para redefinir a senha.');
                document.getElementById('login-email').focus();
                return;
            }

            limparAlerta();
            try {
                const { error } = await supabase.auth.resetPasswordForEmail(email, {
                    redirectTo: window.location.origin + '/login.html',
                });
                if (error) {
                    mostrarAlerta(traduzirErro(error));
                } else {
                    mostrarAlerta(`📧 Link de redefinição enviado para ${email}. Verifique sua caixa de entrada.`, 'sucesso');
                }
            } catch (e) {
                mostrarAlerta(`Erro: ${e.message}`);
            }
        }

        // ── Tradução de erros do Supabase ────────────────────────
        function traduzirErro(error) {
            const msg = error?.message || '';
            if (msg.includes('Invalid login credentials'))    return 'E-mail ou senha incorretos.';
            if (msg.includes('Email not confirmed'))          return 'Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.';
            if (msg.includes('User already registered'))      return 'Já existe uma conta com este e-mail. Tente entrar.';
            if (msg.includes('Password should be at least'))  return 'A senha deve ter pelo menos 6 caracteres.';
            if (msg.includes('Unable to validate email'))     return 'E-mail inválido. Verifique e tente novamente.';
            if (msg.includes('signup is disabled'))           return 'O cadastro está desativado neste projeto Supabase.';
            if (msg.includes('provider is not enabled'))      return 'Este provedor OAuth não está habilitado no projeto Supabase.';
            if (msg.includes('rate limit'))                   return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.';
            return msg || 'Ocorreu um erro. Tente novamente.';
        }

window.trocarAba = trocarAba;
window.toggleSenha = toggleSenha;
window.submeterLogin = submeterLogin;
window.submeterCadastro = submeterCadastro;
window.loginOAuth = loginOAuth;
window.esqueceuSenha = esqueceuSenha;

