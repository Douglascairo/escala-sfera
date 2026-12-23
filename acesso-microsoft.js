(() => {
  const retorno = new URL('./', location.href).href;
  const entrar = document.getElementById('escala-entrar');
  const sair = document.getElementById('escala-sair');
  const mensagem = document.getElementById('escala-acesso-mensagem');
  const acesso = document.getElementById('escala-acesso');
  let iniciou = false;
  let carregando = false;

  if (!window.supabase) {
    mensagem.textContent = 'Não foi possível carregar o login. Atualize a página.';
    return;
  }

  const client = window.supabase.createClient(
    'https://gjzyjlvokxyqnhvureiv.supabase.co',
    'sb_publishable_ZimQtvwFqAvWwBUIBrn-pg_ZTnTF7cg',
    {auth: {flowType: 'pkce'}}
  );

  async function carregarPerfil(session) {
    if (!session || iniciou || carregando) return;
    carregando = true;
    entrar.hidden = true;
    sair.hidden = false;
    mensagem.textContent = 'Carregando as lojas autorizadas…';
    try {
      const {data: {user}, error: usuarioErro} = await client.auth.getUser();
      if (usuarioErro || !user) throw usuarioErro || new Error('Sessão indisponível');
      const {error: vinculoErro} = await client.rpc('escala_vincular_microsoft');
      if (vinculoErro) throw vinculoErro;
      const {data, error} = await client.from('escala_catalogo_lojas')
        .select('cod_loja,loja,turnos,analise,vendas,periodo_vendas').order('ordem');
      if (error) throw error;
      if (!data.length) {
        mensagem.textContent = 'Esta conta ainda não tem acesso a nenhuma loja.';
        return;
      }
      window.iniciarEscala({client, uid: user.id, catalogo: data});
      iniciou = true;
      acesso.hidden = true;
      document.documentElement.dataset.escalaAutorizada = '';
    } catch {
      mensagem.textContent = 'Não foi possível carregar o acesso. Atualize a página ou troque de conta.';
    } finally {
      carregando = false;
    }
  }

  entrar.disabled = false;
  entrar.addEventListener('click', async () => {
    entrar.disabled = true;
    mensagem.textContent = '';
    try {
      const {error} = await client.auth.signInWithOAuth({
        provider: 'azure',
        options: {
          scopes: 'email',
          redirectTo: retorno,
          queryParams: {prompt: 'select_account'}
        }
      });
      if (error) throw error;
    } catch {
      mensagem.textContent = 'Não foi possível abrir o login Microsoft. Tente novamente.';
      entrar.disabled = false;
    }
  });

  async function encerrar() {
    const {error} = await client.auth.signOut({scope: 'local'});
    if (error) {
      mensagem.textContent = 'Não foi possível sair. Tente novamente.';
      return;
    }
    location.replace(retorno);
  }

  sair.addEventListener('click', encerrar);
  document.getElementById('escala-sair-sidebar').addEventListener('click', encerrar);

  if (new URLSearchParams(location.hash.slice(1)).has('error')
      || new URLSearchParams(location.search).has('error')) {
    mensagem.textContent = 'O login Microsoft não foi concluído. Tente novamente.';
    history.replaceState(null, '', retorno);
  }

  client.auth.onAuthStateChange((event, session) => {
    setTimeout(() => {
      if (event === 'SIGNED_OUT' && iniciou) {
        document.documentElement.removeAttribute('data-escala-autorizada');
        location.replace(retorno);
      } else if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') {
        carregarPerfil(session);
      }
    }, 0);
  });
})();
