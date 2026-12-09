async function copiarParaAreaDeTransferencia(texto) {
    if (navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(texto);
            return true;
        } catch {
            // Continua para o fallback abaixo (contexto não seguro ou permissão negada).
        }
    }

    const textarea = document.createElement('textarea');
    textarea.value = texto;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();

    try {
        return document.execCommand('copy');
    } catch {
        return false;
    } finally {
        document.body.removeChild(textarea);
    }
}

async function copyCode(button) {
    const container = button.closest('.comando');
    const codeElement = container?.querySelector('code');

    if (!codeElement) {
        console.error('Não foi possível localizar o comando para copiar.');
        return;
    }

    const texto = codeElement.innerText.trim();
    if (!texto) {
        console.error('Comando vazio; nada para copiar.');
        return;
    }

    const copiou = await copiarParaAreaDeTransferencia(texto);
    if (!copiou) {
        console.error('Erro ao copiar comando para a área de transferência.');
        button.setAttribute('aria-label', 'Erro ao copiar comando');
        button.setAttribute('title', 'Erro ao copiar comando');
        return;
    }

    button.setAttribute('aria-label', 'Comando copiado');
    button.setAttribute('title', 'Comando copiado');
    container.classList.remove('is-copiado');
    void container.offsetWidth;
    container.classList.add('is-copiado');
}

// Função para formatar o valor em USD 
function formatarUsd(valor) {
    const numero = Number(valor);
    if (Number.isNaN(numero)) {
        return '—';
    }
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'USD',
    }).format(numero);
}

let graficoCustosServico;
let graficoCustosRecurso;
const LIMITE_RECURSOS_GRAFICO = 12;
const LIMITE_TAMANHO_ARQUIVO_KB = 100;
const LIMITE_TAMANHO_ARQUIVO_BYTES = LIMITE_TAMANHO_ARQUIVO_KB * 1024;

function prepararDadosGraficoRecursos(recursos) {
    const recursosComCusto = recursos
        .map((recurso, indice) => ({
            id: String(recurso.id ?? `Recurso ${indice + 1}`),
            custo: Number(recurso.custoMensal),
        }))
        .filter((recurso) => Number.isFinite(recurso.custo) && recurso.custo >= 0)
        .sort((a, b) => b.custo - a.custo);

    const principais = recursosComCusto.slice(0, LIMITE_RECURSOS_GRAFICO);
    const custoDemais = recursosComCusto
        .slice(LIMITE_RECURSOS_GRAFICO)
        .reduce((total, recurso) => total + recurso.custo, 0);

    if (custoDemais > 0) {
        principais.push({
            id: 'Demais recursos',
            custo: custoDemais,
            quantidade: recursosComCusto.length - LIMITE_RECURSOS_GRAFICO,
        });
    }

    return principais;
}

function criarElementoGrafico(tipo, classe, texto) {
    const elemento = document.createElement(tipo);
    elemento.className = classe;
    if (texto !== undefined) {
        elemento.textContent = texto;
    }
    return elemento;
}

function renderizarGraficosFallback(recursos) {
    const areaPizza = document.querySelector('.grafico-area--pizza');
    const areaRecursos = document.querySelector('#grafico-custos-recurso')?.parentElement;
    if (!areaPizza || !areaRecursos) {
        return;
    }

    const custosPorServico = new Map();
    const recursosComCusto = recursos
        .map((recurso, indice) => ({
            id: String(recurso.id ?? `Recurso ${indice + 1}`),
            servico: String(recurso.servico ?? 'Outros'),
            custo: Number(recurso.custoMensal),
        }))
        .filter((recurso) => Number.isFinite(recurso.custo) && recurso.custo >= 0);

    recursosComCusto.forEach((recurso) => {
        custosPorServico.set(recurso.servico, (custosPorServico.get(recurso.servico) ?? 0) + recurso.custo);
    });

    const cores = ['#123b9c', '#f59e0b', '#23815e', '#a855f7', '#ef4444', '#0891b2', '#64748b'];
    const servicos = [...custosPorServico.entries()];
    const total = servicos.reduce((soma, [, custo]) => soma + custo, 0);
    let inicio = 0;
    const fatias = servicos.map(([, custo], indice) => {
        const fim = inicio + (total ? custo / total * 100 : 0);
        const fatia = `${cores[indice % cores.length]} ${inicio}% ${fim}%`;
        inicio = fim;
        return fatia;
    });

    const pizza = criarElementoGrafico('div', 'grafico-fallback-pizza');
    pizza.style.background = total ? `conic-gradient(${fatias.join(', ')})` : '#e5e7eb';
    const legenda = criarElementoGrafico('div', 'grafico-fallback-legenda');
    servicos.forEach(([servico, custo], indice) => {
        const item = criarElementoGrafico('div', 'grafico-fallback-legenda-item');
        const marcador = criarElementoGrafico('span', 'grafico-fallback-marcador');
        marcador.style.backgroundColor = cores[indice % cores.length];
        item.append(marcador, criarElementoGrafico('span', '', `${servico}: ${formatarUsd(custo)}`));
        legenda.appendChild(item);
    });
    areaPizza.replaceChildren(pizza, legenda);

    const dadosGrafico = prepararDadosGraficoRecursos(recursos);
    const maiorCusto = Math.max(...dadosGrafico.map((recurso) => recurso.custo), 0);
    const barras = criarElementoGrafico('div', 'grafico-fallback-barras');
    dadosGrafico.forEach((recurso) => {
        const coluna = criarElementoGrafico('div', 'grafico-fallback-coluna');
        const barra = criarElementoGrafico('div', 'grafico-fallback-barra');
        barra.style.width = `${maiorCusto ? recurso.custo / maiorCusto * 100 : 0}%`;
        barra.title = `${recurso.id}: ${formatarUsd(recurso.custo)}`
            + (recurso.quantidade ? ` (${recurso.quantidade} recursos)` : '');
        coluna.append(barra, criarElementoGrafico('span', 'grafico-fallback-label', recurso.id));
        barras.appendChild(coluna);
    });
    areaRecursos.replaceChildren(barras);
}

function renderizarGraficos(recursos) {
    if (typeof Chart === 'undefined') {
        console.error('Não foi possível carregar a biblioteca de gráficos.');
        renderizarGraficosFallback(recursos);
        return;
    }

    try {
        graficoCustosServico?.destroy();
        graficoCustosRecurso?.destroy();

        const custosPorServico = new Map();
        recursos.forEach((recurso) => {
            const custo = Number(recurso.custoMensal);
            if (!Number.isFinite(custo) || custo < 0) {
                return;
            }

            const servico = String(recurso.servico ?? 'Outros');
            custosPorServico.set(servico, (custosPorServico.get(servico) ?? 0) + custo);
        });

        const cores = ['#123b9c', '#f59e0b', '#23815e', '#a855f7', '#ef4444', '#0891b2', '#64748b'];
        const labelsServicos = [...custosPorServico.keys()];
        const valoresServicos = [...custosPorServico.values()];
        const dadosGrafico = prepararDadosGraficoRecursos(recursos);
        const labelsRecursos = dadosGrafico.map((recurso) => recurso.id);
        const custosRecursos = dadosGrafico.map((recurso) => recurso.custo);

        graficoCustosServico = new Chart(document.getElementById('grafico-custos-servico'), {
        type: 'pie',
        data: {
            labels: labelsServicos,
            datasets: [{
                data: valoresServicos,
                backgroundColor: labelsServicos.map((_, indice) => cores[indice % cores.length]),
                borderColor: '#ffffff',
                borderWidth: 2,
            }],
        },
        options: {
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom' },
                tooltip: { callbacks: { label: (context) => ` ${formatarUsd(context.raw)}` } },
            },
        },
        });

        graficoCustosRecurso = new Chart(document.getElementById('grafico-custos-recurso'), {
        type: 'bar',
        data: {
            labels: labelsRecursos,
            datasets: [{
                label: 'Custo mensal',
                data: custosRecursos,
                backgroundColor: '#123b9c',
                borderRadius: 5,
            }],
        },
        options: {
            maintainAspectRatio: false,
            indexAxis: 'y',
            scales: {
                y: {
                    ticks: {
                        autoSkip: false,
                        callback: (valor) => labelsRecursos[valor]?.length > 32
                            ? `${labelsRecursos[valor].slice(0, 29)}...`
                            : labelsRecursos[valor],
                    },
                },
                x: {
                    beginAtZero: true,
                    ticks: { callback: (valor) => formatarUsd(valor) },
                },
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        title: (items) => {
                            const recurso = dadosGrafico[items[0].dataIndex];
                            return recurso.quantidade
                                ? `${recurso.id} (${recurso.quantidade} recursos)`
                                : recurso.id;
                        },
                        label: (context) => ` ${formatarUsd(context.raw)}`,
                    },
                },
            },
        },
        });
    } catch (erro) {
        console.error('Não foi possível desenhar os gráficos:', erro);
        renderizarGraficosFallback(recursos);
    }
}

function mostrarErroAnalise(mensagem) {
    const el = document.getElementById('analise-erro');
    if (!el) return;
    el.textContent = mensagem;
    el.hidden = !mensagem;
}

function escaparHtml(texto) {
    return texto
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
}

function formatarInlineMarkdown(texto) {
    return escaparHtml(texto)
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/__(.+?)__/g, '<strong>$1</strong>')
        .replace(/(^|[^*\w])\*([^*\s](?:[^*]*[^*\s])?)\*(?![*\w])/g, '$1<em>$2</em>');
}

function formatarCelulaMarkdown(texto) {
    return formatarInlineMarkdown(texto.trim());
}

function ehSeparadorDeTabela(linha) {
    const celulas = linha.trim().replace(/^\||\|$/g, '').split('|');
    return celulas.length >= 2
        && celulas.every((celula) => /^\s*:?-{3,}:?\s*$/.test(celula));
}

function separarCelulasTabela(linha) {
    return linha.trim().replace(/^\||\|$/g, '').split('|');
}

function ehTituloPrioridade(linha) {
    return linha.replace(/[*_:#]/g, '').trim().toLowerCase() === 'prioridade de ação';
}

function classePrioridadeSegura(texto) {
    const valor = String(texto ?? '').trim().toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
    if (valor === 'alta') return 'prioridade prioridade--alta';
    if (valor === 'media') return 'prioridade prioridade--media';
    if (valor === 'baixa') return 'prioridade prioridade--baixa';
    return 'prioridade';
}

function renderizarTabelaPrioridade(acao, prioridade, justificativa) {
    return `<div class="markdown-table-wrap"><table class="markdown-table">
        <thead><tr><th scope="col">Ação</th><th scope="col">Prioridade</th><th scope="col">Por quê</th></tr></thead>
        <tbody><tr>
            <td>${formatarCelulaMarkdown(acao)}</td>
            <td class="${classePrioridadeSegura(prioridade)}">${formatarCelulaMarkdown(prioridade)}</td>
            <td>${formatarCelulaMarkdown(justificativa)}</td>
        </tr></tbody>
    </table></div>`;
}

function formatarMarkdown(texto) {
    const linhas = texto.split(/\r?\n/);
    const html = [];
    let listaAtual = null;

    const fecharLista = () => {
        if (listaAtual) {
            html.push(`</${listaAtual}>`);
            listaAtual = null;
        }
    };

    const formatarLinha = formatarInlineMarkdown;

    for (let indice = 0; indice < linhas.length; indice++) {
        const linha = linhas[indice];
        const conteudo = linha.trim();
        const itemNumerado = conteudo.match(/^\d+\.\s+(.+)$/);
        const itemMarcado = conteudo.match(/^[-*]\s+(.+)$/);

        if (/^(-{3,}|\*{3,}|_{3,})$/.test(conteudo)) {
            fecharLista();
            html.push('<hr>');
            continue;
        }

        if (ehTituloPrioridade(conteudo)
            && linhas[indice + 2]
            && /^[-*]\s+/.test(linhas[indice + 1].trim())
            && /^[-*]\s+/.test(linhas[indice + 2].trim())) {
            fecharLista();
            const prioridadeTexto = linhas[indice + 1].trim().replace(/^[-*]\s+/, '');
            const prioridade = prioridadeTexto.match(/\b(alta|m[ée]dia|baixa)\b/i)?.[1] ?? 'Baixa';
            const acao = 'Ação recomendada';
            const justificativa = linhas[indice + 2].trim().replace(/^[-*]\s+/, '');
            html.push(`<p><strong>Prioridade de ação</strong></p>`);
            html.push(renderizarTabelaPrioridade(acao, prioridade, justificativa));
            indice += 2;
            continue;
        }

        if (conteudo.includes('|') && linhas[indice + 1]
            && ehSeparadorDeTabela(linhas[indice + 1])) {
            fecharLista();
            const cabecalho = separarCelulasTabela(conteudo);
            const indicePrioridade = cabecalho.findIndex((celula) =>
                celula.trim().toLowerCase() === 'prioridade');
            const linhasTabela = [];
            let indiceLinha = indice + 2;

            while (indiceLinha < linhas.length
                && linhas[indiceLinha].trim().includes('|')
                && linhas[indiceLinha].trim() !== '') {
                linhasTabela.push(separarCelulasTabela(linhas[indiceLinha]));
                indiceLinha++;
            }

            html.push('<div class="markdown-table-wrap"><table class="markdown-table"><thead><tr>');
            html.push(cabecalho.map((celula) => `<th scope="col">${formatarCelulaMarkdown(celula)}</th>`).join(''));
            html.push('</tr></thead><tbody>');
            linhasTabela.forEach((celulas) => {
                html.push('<tr>');
                cabecalho.forEach((_, indiceCelula) => {
                    const celula = celulas[indiceCelula] ?? '';
                    const classePrioridade = indiceCelula === indicePrioridade
                        ? ` class="${classePrioridadeSegura(celula)}"`
                        : '';
                    html.push(`<td${classePrioridade}>${formatarCelulaMarkdown(celula)}</td>`);
                });
                html.push('</tr>');
            });
            html.push('</tbody></table></div>');
            indice = indiceLinha - 1;
            continue;
        }

        if (itemNumerado || itemMarcado) {
            const tipo = itemNumerado ? 'ol' : 'ul';
            const item = itemNumerado ? itemNumerado[1] : itemMarcado[1];
            if (listaAtual !== tipo) {
                fecharLista();
                html.push(`<${tipo}>`);
                listaAtual = tipo;
            }
            html.push(`<li>${formatarLinha(item)}</li>`);
        } else if (conteudo) {
            fecharLista();
            html.push(`<p>${formatarLinha(conteudo)}</p>`);
        } else {
            fecharLista();
        }
    }

    fecharLista();
    return html.join('');
}

function renderizarResultado(dados) {
    document.getElementById('res-total-recursos').textContent =
        dados.totalRecursos ?? (dados.instancias?.length ?? 0);
    document.getElementById('res-total-paradas').textContent = dados.totalParadas ?? 0;
    document.getElementById('res-custo-mensal').textContent = formatarUsd(dados.custoMensal);

    const recomendacao = dados.recomendacao ?? 'Sem recomendação.';
    document.getElementById('res-recomendacao').innerHTML = formatarMarkdown(recomendacao);

    const tbody = document.getElementById('res-tabela-recursos');
    tbody.replaceChildren();

    const lista = dados.recursos ?? dados.instancias ?? [];
    renderizarGraficos(lista);
    if (lista.length === 0) {
        const tr = document.createElement('tr');
        tr.innerHTML = '<td colspan="4" class="table-empty">Nenhum recurso encontrado.</td>';
        tbody.appendChild(tr);
    } else {
        for (const item of lista) {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${escaparHtml(String(item.id ?? '—'))}</td>
                <td>${escaparHtml(String(item.servico ?? 'EC2'))}</td>
                <td>${escaparHtml(String(item.tipo ?? '—'))}${item.estado ? ` / ${escaparHtml(String(item.estado))}` : ''}</td>
                <td>${formatarUsd(item.custoMensal)}</td>
            `;
            tbody.appendChild(tr);
        }
    }

    document.getElementById('resultado-analise').hidden = false;
}

async function enviarAnalise(event) {
    event.preventDefault();

    const input = document.getElementById('arquivo-json');
    const btn = document.getElementById('btn-analisar');
    const carregando = document.getElementById('analise-carregando');

    mostrarErroAnalise('');
    document.getElementById('resultado-analise').hidden = true;

    if (!input?.files?.length) {
        mostrarErroAnalise('Selecione um arquivo JSON.');
        return;
    }

    const arquivo = input.files[0];
    if (arquivo.size > LIMITE_TAMANHO_ARQUIVO_BYTES) {
        mostrarErroAnalise(
            `Arquivo grande demais (${Math.ceil(arquivo.size / 1024)} KB). `
                + `Inventários típicos têm cerca de 3 KB; o limite é ${LIMITE_TAMANHO_ARQUIVO_KB} KB.`
        );
        return;
    }

    const formData = new FormData();
    formData.append('file', arquivo);
    const usarIa = document.getElementById('usar-ia')?.checked === true;
    formData.append('usarIa', usarIa ? 'true' : 'false');

    const headers = {};
    const apiKey = window.CLOUDSAVER_API_KEY || localStorage.getItem('cloudsaverApiKey') || '';
    if (apiKey) {
        headers['X-API-Key'] = apiKey;
    }

    btn.disabled = true;
    carregando.hidden = false;

    try {
        const resposta = await fetch('/api/analise', {
            method: 'POST',
            headers,
            body: formData,
        });

        if (!resposta.ok) {
            const texto = await resposta.text();
            mostrarErroAnalise(
                texto || `Erro na análise (HTTP ${resposta.status}). Verifique o JSON.`
            );
            return;
        }

        const dados = await resposta.json();
        renderizarResultado(dados);
    } catch (erro) {
        console.error(erro);
        mostrarErroAnalise('Falha de rede. A aplicação está rodando em http://localhost:8080?');
    } finally {
        btn.disabled = false;
        carregando.hidden = true;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.copy-bottom').forEach((button) => {
        button.addEventListener('click', () => {
            copyCode(button);
        });
    });

    const form = document.getElementById('form-analise');
    form?.addEventListener('submit', enviarAnalise);

    const input = document.getElementById('arquivo-json');
    const nomeArquivo = document.getElementById('nome-arquivo');
    input?.addEventListener('change', () => {
        const file = input.files?.[0];
        if (nomeArquivo) {
            nomeArquivo.textContent = file ? file.name : 'Nenhum arquivo selecionado';
        }
    });

    const links = [...document.querySelectorAll('.side-nav-link')];
    const atualizarMenu = () => {
        const paginaAtual = window.location.pathname.split('/').pop() || 'index.html';
        links.forEach((link) => {
            const destino = link.getAttribute('href')?.split('#')[0];
            link.classList.toggle('is-active', destino === paginaAtual);
        });
    };

    window.addEventListener('hashchange', atualizarMenu);
    atualizarMenu();
});