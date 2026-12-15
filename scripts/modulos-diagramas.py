"""Gera as páginas "Módulo N" (versões ampliadas, por módulo) do DER e dos diagramas de classes.

Decisão de 2026-12-12 (orientador: "separar por módulos"). A primeira página de cada .drawio é a
fonte; este script copia as caixas de cada módulo para uma página própria, numa grade compacta
que cabe legível na largura de uma folha. Rodar de novo substitui as páginas de módulo.

    python scripts/modulos-diagramas.py

Mudou a primeira página (caixa nova, atributo novo)? Rode o script e exporte os PNGs de novo.
Caixa nova precisa entrar num módulo em MODULOS/CASA e numa grade abaixo.
"""
import copy
import re
import sys
import xml.etree.ElementTree as ET

MODULOS = [
    (1, 'Pessoas e acesso'),
    (2, 'Candidaturas e triagem'),
    (3, 'Doação'),
    (4, 'Privacidade (LGPD)'),
    (5, 'Solicitações, eventos e campanhas'),
    (6, 'Divulgação'),
    (7, 'Sistema'),
]
NOME = dict(MODULOS)

# Em que módulo cada entidade é descrita (para a etiqueta das caixas tracejadas).
CASA = {
    'pessoa': 1, 'papel': 1, 'registro_auditoria': 1, 'conta_institucional': 1,
    'candidatura': 2, 'cand_funcionario': 2, 'cand_voluntario': 2, 'triavel': 2,
    'doacao': 3, 'chave_pix_institucional': 3,
    'consentimento': 4, 'aviso_privacidade': 4, 'anonimizacao': 4,
    'solicitacao_externa': 5, 'evento': 5, 'campanha': 5, 'recurso': 5,
    'noticia': 6, 'conteudo_institucional': 6, 'conteudo_institucional_imagem': 6, 'item_necessario': 6,
    'arquivo': 7, 'token_senha': 7, 'falha_email': 7, 'configuracao': 7,
}


def texto(v):
    return re.sub(r'<[^>]+>', ' ', (v or '').replace('&lt;', '<').replace('&gt;', '>')).strip()


def sem_restricao(estilo):
    partes = [p for p in estilo.split(';') if p and p.split('=')[0] not in (
        'exitX', 'exitY', 'exitDx', 'exitDy', 'exitPerimeter', 'entryX', 'entryY', 'entryDx', 'entryDy', 'entryPerimeter')]
    return ';'.join(partes) + ';'


LADOS = {'R': (1, 0.5), 'L': (0, 0.5), 'T': (0.5, 0), 'B': (0.5, 1)}
DIRECAO = {'R': (1, 0), 'L': (-1, 0), 'T': (0, -1), 'B': (0, 1)}


class Pagina:
    def __init__(self, arquivo, tipo):
        self.arquivo = arquivo
        self.tipo = tipo  # der | dominio | projeto
        self.bruto = open(arquivo, encoding='utf-8').read()
        raiz = ET.fromstring(self.bruto)
        self.diagramas = raiz.findall('diagram')
        modelo = self.diagramas[0].find('mxGraphModel')
        self.modelo_attr = dict(modelo.attrib)
        self.celulas = list(modelo.find('root'))
        self.por_id = {c.get('id'): c for c in self.celulas}
        self.filhos = {}
        for c in self.celulas:
            self.filhos.setdefault(c.get('parent'), []).append(c)

    def nome(self, cid):
        """Nome da tabela de uma caixa (tira «entity» etc.)."""
        v = texto(self.por_id[cid].get('value'))
        v = re.sub(r'«[^»]*»', '', v).strip()
        return v.split()[0] if v else cid

    def geo(self, cid):
        g = self.por_id[cid].find('mxGeometry')
        return float(g.get('width')), float(g.get('height'))


def gerar(pag, modulos, gx, gy0, margem=40):
    paginas = []
    for num, spec in modulos:
        pref = f'm{num}_'
        celulas = []
        pos = {}

        # --- tamanhos de cada item da grade -------------------------------------------------
        itens = {}
        for r, linha in enumerate(spec['grade']):
            for c, item in enumerate(linha):
                if not item:
                    continue
                ref = item.startswith('ref:')
                cid = item[4:] if ref else item
                w, h = pag.geo(cid)
                if ref:
                    h = {'der': h, 'dominio': 44, 'projeto': 56}[pag.tipo]
                    w = max(w, 230) if pag.tipo == 'der' else w
                itens[cid] = (r, c, w, h, ref)
        ncol = max(len(l) for l in spec['grade'])
        nlin = len(spec['grade'])
        largura = [max([w for (r, c, w, h, _) in itens.values() if c == k] or [0]) for k in range(ncol)]
        altura = [max([h for (r, c, w, h, _) in itens.values() if r == k] or [0]) for k in range(nlin)]
        gxs = spec.get("gx", gx)
        gy = spec.get("gy", gy0)
        topo = margem + 70
        for cid, (r, c, w, h, ref) in itens.items():
            x = margem + sum(largura[:c]) + c * gxs + (largura[c] - w) / 2
            y = topo + sum(altura[:r]) + r * gy + (altura[r] - h) / 2
            pos[cid] = (x, y, w, h, ref)

        # --- caixas -------------------------------------------------------------------------
        for cid, (x, y, w, h, ref) in pos.items():
            orig = pag.por_id[cid]
            novo = copy.deepcopy(orig)
            novo.set('id', pref + cid)
            novo.set('parent', '1')
            g = novo.find('mxGeometry')
            g.set('x', f'{x:.0f}'); g.set('y', f'{y:.0f}'); g.set('width', f'{w:.0f}'); g.set('height', f'{h:.0f}')
            if ref:
                nome = pag.nome(cid)
                casa = CASA.get(nome)
                rotulo = f'módulo {casa}' if casa else ''
                estilo = orig.get('style')
                estilo = re.sub(r'fillColor=[^;]*', 'fillColor=#F2F2F2', estilo)
                estilo = re.sub(r'strokeColor=[^;]*', 'strokeColor=#808080', estilo)
                estilo = re.sub(r'swimlaneFillColor=[^;]*', 'swimlaneFillColor=#F2F2F2', estilo)
                estilo = re.sub(r'startSize=\d+', f'startSize={h:.0f}', estilo)
                estilo += 'dashed=1;fontColor=#404040;'
                if pag.tipo == 'der':
                    novo.set('value', f'{nome}<br><span style="font-size:11px">(ver {rotulo})</span>')
                else:
                    novo.set('value', f'{orig.get("value")}<br><span style="font-weight:normal;font-size:10px">(ver {rotulo})</span>')
                novo.set('style', estilo)
                celulas.append(novo)
            else:
                celulas.append(novo)
                for filho in _descendentes(pag, cid):
                    f = copy.deepcopy(filho)
                    f.set('id', pref + filho.get('id'))
                    f.set('parent', pref + filho.get('parent'))
                    celulas.append(f)

        # --- ligações -----------------------------------------------------------------------
        for lig in spec['ligacoes']:
            celulas.extend(_ligacao(pag, pref, pos, lig))

        # --- notas e enumerações em faixa no pé ---------------------------------------------
        y_pe = topo + sum(altura) + (nlin - 1) * gy + 80
        largura_total = sum(largura) + (ncol - 1) * gxs
        x = margem
        alt_faixa = 0
        for nid in spec.get('notas', []):
            n = copy.deepcopy(pag.por_id[nid])
            n.set('id', pref + nid)
            g = n.find('mxGeometry')
            w, h = float(g.get('width')), float(g.get('height'))
            if x + w > margem + max(largura_total, 600) and x > margem:
                x = margem; y_pe += alt_faixa + 16; alt_faixa = 0
            g.set('x', f'{x:.0f}'); g.set('y', f'{y_pe:.0f}')
            x += w + 16; alt_faixa = max(alt_faixa, h)
            celulas.append(n)
        if spec.get('notas'):
            y_pe += alt_faixa + 30
        enums = _enumeracoes(pag, [cid for cid, p in pos.items() if not p[4]])
        if enums:
            celulas.append(_texto(pref + 'enum_titulo', 'Enumerações deste módulo', margem, y_pe, 300, 24, 13, negrito=True))
            y_pe += 30; x = margem; alt_faixa = 0
            for eid in enums:
                e = copy.deepcopy(pag.por_id[eid])
                e.set('id', pref + eid)
                g = e.find('mxGeometry')
                w, h = float(g.get('width')), float(g.get('height'))
                if x + w > margem + max(largura_total, 600) and x > margem:
                    x = margem; y_pe += alt_faixa + 16; alt_faixa = 0
                g.set('x', f'{x:.0f}'); g.set('y', f'{y_pe:.0f}')
                x += w + 16; alt_faixa = max(alt_faixa, h)
                celulas.append(e)
                for filho in _descendentes(pag, eid):
                    f = copy.deepcopy(filho)
                    f.set('id', pref + filho.get('id'))
                    f.set('parent', pref + filho.get('parent'))
                    celulas.append(f)
            y_pe += alt_faixa

        titulo = {'der': 'DER', 'dominio': 'Diagrama de Classes de Domínio', 'projeto': 'Diagrama de Classes de Projeto'}[pag.tipo]
        # Título e legenda na largura do desenho, para o PNG não sobrar em branco à direita.
        nome_titulo = f'SAGE — {titulo} · Módulo {num}: {NOME[num]}'
        larg_texto = max(largura_total, len(nome_titulo) * 10.5)
        celulas.insert(0, _texto(pref + 'titulo', nome_titulo, margem, margem, int(larg_texto), 30, 18, negrito=True))
        if any(p[4] for p in pos.values()):
            celulas.insert(1, _texto(pref + 'legenda', 'Caixas cinza tracejadas: entidades de outro módulo, mostradas só para indicar a ligação.',
                                     margem, margem + 32, int(larg_texto), 22, 12))
        larg_pag = int(margem * 2 + larg_texto + 60)
        alt_pag = int(y_pe + margem)
        paginas.append((num, larg_pag, alt_pag, celulas))
    return paginas


def _descendentes(pag, cid):
    for f in pag.filhos.get(cid, []):
        if f.get('edge'):
            continue
        yield f
        yield from _descendentes(pag, f.get('id'))


def _texto(cid, valor, x, y, w, h, tam, negrito=False):
    c = ET.Element('mxCell', id=cid, parent='1', vertex='1', value=valor,
                   style=f'text;html=1;align=left;verticalAlign=middle;fontSize={tam};{"fontStyle=1;" if negrito else ""}')
    ET.SubElement(c, 'mxGeometry', x=f'{x:.0f}', y=f'{y:.0f}', width=f'{w}', height=f'{h}', **{'as': 'geometry'})
    return c


def _lados(a, b):
    ax, ay, aw, ah, _ = a
    bx, by, bw, bh, _ = b
    acx, acy, bcx, bcy = ax + aw / 2, ay + ah / 2, bx + bw / 2, by + bh / 2
    if abs(acy - bcy) < 2:
        return ('R', 'L') if acx < bcx else ('L', 'R')
    if abs(acx - bcx) < 2:
        return ('B', 'T') if acy < bcy else ('T', 'B')
    # em L: sai na vertical, entra pelo lado
    return ('B' if acy < bcy else 'T', 'L' if acx < bcx else 'R')


def _ligacao(pag, pref, pos, lig):
    """lig = (id_ligacao_original | None, origem, destino, opções)."""
    oid, src, tgt = lig[:3]
    opc = lig[3] if len(lig) > 3 else {}
    out = []
    if oid:
        orig = pag.por_id[oid]
        e = copy.deepcopy(orig)
        e.set('id', pref + oid)
        estilo = orig.get('style')
    else:
        e = ET.Element('mxCell', id=pref + opc['id'], parent='1', edge='1', value=opc.get('valor', ''))
        ET.SubElement(e, 'mxGeometry', relative='1', **{'as': 'geometry'})
        estilo = opc['estilo']
    e.set('parent', '1')
    e.set('source', pref + src)
    e.set('target', pref + tgt)
    for k in ('sourcePoint', 'targetPoint'):
        pass
    g = e.find('mxGeometry')
    for filho in list(g):
        g.remove(filho)
    for k in list(g.attrib):
        if k not in ('relative', 'as'):
            del g.attrib[k]
    if 'lados' in opc:
        ls, lt = opc['lados']
    else:
        ls, lt = _lados(pos[src], pos[tgt])
    if opc.get('manter_restricao'):
        estilo = orig.get('style')
    else:
        estilo = sem_restricao(estilo)
        sx, sy = opc.get('ponto_origem', LADOS[ls])
        tx, ty = opc.get('ponto_destino', LADOS[lt])
        estilo += f'exitX={sx};exitY={sy};exitDx=0;exitDy=0;entryX={tx};entryY={ty};entryDx=0;entryDy=0;'
    e.set('style', estilo)
    if 'pontos' in opc:
        arr = ET.SubElement(g, 'Array', **{'as': 'points'})
        for (px, py) in opc['pontos'](pos):
            ET.SubElement(arr, 'mxPoint', x=f'{px:.0f}', y=f'{py:.0f}')
    out.append(e)
    # rótulos de multiplicidade/cardinalidade
    if oid:
        for lab in pag.filhos.get(oid, []):
            l = copy.deepcopy(lab)
            l.set('id', pref + lab.get('id'))
            l.set('parent', pref + oid)
            lg = l.find('mxGeometry')
            xrel = float(lg.get('x', '0'))
            for f in list(lg):
                lg.remove(f)
            ponta = ls if xrel < 0 else lt
            dx, dy = DIRECAO[ponta]
            # Afasta o rótulo da caixa, no sentido em que a linha sai dela: na horizontal fica
            # acima da linha; na vertical, à direita.
            meia = len(texto(l.get('value'))) * (4.2 if pag.tipo == 'der' else 3.6)
            if ponta in ('R', 'L'):
                ox, oy = dx * (meia + 8), -11
            else:
                ox, oy = meia + 7, dy * 14
            lg.set('x', '-1' if xrel < 0 else '1')
            ET.SubElement(lg, 'mxPoint', x=f'{ox:.0f}', y=f'{oy:.0f}', **{'as': 'offset'})
            out.append(l)
    return out


def _enumeracoes(pag, classes):
    if pag.tipo == 'der':
        return []
    textos = ' '.join(texto(c.get('value')) for cid in classes for c in [pag.por_id[cid], *_descendentes(pag, cid)])
    enums = []
    for c in pag.celulas:
        if '«enumeration»' in (c.get('value') or '') and c.get('parent') == '1':
            nome = texto(c.get('value')).replace('«enumeration»', '').strip()
            if re.search(r'\b' + re.escape(nome) + r'\b', textos):
                enums.append(c.get('id'))
    return enums


def gravar(pag, paginas):
    corpo = pag.bruto
    # tira páginas de módulo de uma execução anterior
    corpo = re.sub(r'\s*<diagram id="mod\d+"[\s\S]*?</diagram>', '', corpo)
    novas = []
    for num, larg, alt, celulas in paginas:
        d = ET.Element('diagram', id=f'mod{num}', name=f'Módulo {num} — {NOME[num]}')
        attr = dict(pag.modelo_attr)
        attr.update(pageWidth=str(larg), pageHeight=str(alt), dx='0', dy='0')
        m = ET.SubElement(d, 'mxGraphModel', **attr)
        r = ET.SubElement(m, 'root')
        ET.SubElement(r, 'mxCell', id='0')
        ET.SubElement(r, 'mxCell', id='1', parent='0')
        for c in celulas:
            r.append(c)
        ET.indent(d, space='  ', level=1)
        novas.append('  ' + ET.tostring(d, encoding='unicode'))
    corpo = corpo.replace('</mxfile>', '\n'.join(novas) + '\n</mxfile>')
    open(pag.arquivo, 'w', encoding='utf-8', newline='').write(corpo)


# ================================================================ módulos de cada diagrama

import os
raiz = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


# ---------------------------------------------------------------- DER (sem módulo 7: o DER não tem tabelas de sistema)
def ponte(a, b, lado):
    """Caminho por cima (lado=-1) ou por baixo (1) entre duas caixas da mesma linha."""
    def pontos(pos):
        ax, ay, aw, ah, _ = pos[a]
        bx, by, bw, bh, _ = pos[b]
        y = (min(ay, by) - 34) if lado < 0 else (max(ay + ah, by + bh) + 34)
        return [(ax + aw / 2, y), (bx + bw / 2, y)]
    return pontos


der = Pagina(raiz + '/docs/der-sage.drawio', 'der')
T = lambda p: {'manter_restricao': True}
DER = [
    (1, {'grade': [
        ['pessoa', 'executa_pessoa', 'registro_auditoria'],
        ['pertence', None, 'executa_conta'],
        ['papel', None, 'conta_institucional'],
    ], 'ligacoes': [
        ('l10', 'pessoa', 'pertence'), ('l11', 'papel', 'pertence'),
        ('l28', 'pessoa', 'executa_pessoa'), ('l29', 'registro_auditoria', 'executa_pessoa'),
        ('l30', 'conta_institucional', 'executa_conta'), ('l31', 'registro_auditoria', 'executa_conta'),
    ]}),
    (2, {'grade': [
        [None, 'ref:pessoa', None],
        [None, 'submete', None],
        [None, 'candidatura', None],
        [None, 'tri', None],
        ['cand_funcionario', None, 'cand_voluntario'],
    ], 'ligacoes': [
        ('l5', 'pessoa', 'submete'), ('l4', 'candidatura', 'submete'),
        ('l1', 'candidatura', 'tri', {'manter_restricao': True}),
        ('l2', 'cand_funcionario', 'tri', {'manter_restricao': True}),
        ('l3', 'cand_voluntario', 'tri', {'manter_restricao': True}),
    ]}),
    (3, {'grade': [
        ['ref:pessoa', 'realiza', 'doacao'],
        [None, None, 'chavepix'],
    ], 'ligacoes': [('l9', 'pessoa', 'realiza'), ('l8', 'doacao', 'realiza')]}),
    (4, {'grade': [
        ['ref:pessoa', None, 'ref:candidatura'],
        ['aceita_pessoa', None, 'aceita_cand'],
        [None, 'consentimento', None],
        ['aceita_sol', None, 'referencia'],
        ['ref:solicitacao', None, 'aviso'],
        [None, 'anonimizacao', 'origina'],
    ], 'gy': 60, 'ligacoes': [
        ('l12', 'pessoa', 'aceita_pessoa'),
        ('l13', 'consentimento', 'aceita_pessoa', {'lados': ('T', 'R'), 'ponto_origem': (0.25, 0)}),
        ('l6', 'candidatura', 'aceita_cand'),
        ('l7', 'consentimento', 'aceita_cand', {'lados': ('T', 'L'), 'ponto_origem': (0.75, 0)}),
        ('l17', 'consentimento', 'aceita_sol', {'lados': ('B', 'R'), 'ponto_origem': (0.25, 1)}),
        ('l16', 'solicitacao', 'aceita_sol'),
        ('l14', 'consentimento', 'referencia', {'lados': ('B', 'L'), 'ponto_origem': (0.75, 1)}),
        ('l15', 'aviso', 'referencia'),
        ('l24', 'anonimizacao', 'origina', {'lados': ('T', 'T'), 'pontos': ponte('anonimizacao', 'origina', -1)}),
        ('l25', 'anonimizacao', 'origina', {'lados': ('B', 'B'), 'pontos': ponte('anonimizacao', 'origina', 1)}),
    ]}),
    (5, {'grade': [
        ['solicitacao', 'decorre_camp', 'campanha'],
        ['decorre_ev', None, 'arrecada'],
        ['evento', None, 'recurso'],
    ], 'ligacoes': [
        ('l21', 'solicitacao', 'decorre_camp'), ('l20', 'campanha', 'decorre_camp'),
        ('l23', 'solicitacao', 'decorre_ev'), ('l22', 'evento', 'decorre_ev'),
        ('l18', 'campanha', 'arrecada'), ('l19', 'recurso', 'arrecada'),
    ]}),
    (6, {'grade': [
        ['conteudo', 'contem', 'conteudo_img'],
        ['noticia', None, 'item'],
    ], 'ligacoes': [('l26', 'conteudo', 'contem'), ('l27', 'conteudo_img', 'contem')]}),
]
gravar(der, gerar(der, DER, gx=80, gy0=70))


def laco(cid):
    """Pontos de uma associação reflexiva, pelo lado direito da caixa."""
    def pontos(pos):
        x, y, w, h, _ = pos[cid]
        return [(x + w + 45, y + 0.12 * h), (x + w + 45, y + 0.78 * h)]
    return {'lados': ('R', 'R'), 'ponto_origem': (1, 0.12), 'ponto_destino': (1, 0.78), 'pontos': pontos}


# ---------------------------------------------------------------- Classes de domínio
dom = Pagina(raiz + '/docs/diagrama-classes-dominio.drawio', 'dominio')
DOM = [
    (1, {'grade': [['pessoa', 'registro_auditoria'], ['papel', 'conta_institucional']],
         'ligacoes': [('e7', 'pessoa', 'papel'), ('e15', 'pessoa', 'registro_auditoria'),
                      ('e16', 'conta_institucional', 'registro_auditoria')],
         'notas': ['n2', 'n5']}),
    (2, {'grade': [['ref:pessoa', 'candidatura'], ['candfunc', 'candvol']],
         'ligacoes': [('e5', 'pessoa', 'candidatura'),
                      ('e8', 'candfunc', 'candidatura', {'lados': ('T', 'B')}),
                      ('e9', 'candvol', 'candidatura', {'lados': ('T', 'B')})]}),
    (3, {'grade': [['ref:pessoa', 'doacao'], [None, 'chavepix']],
         'ligacoes': [('e6', 'pessoa', 'doacao')], 'notas': ['n4']}),
    (4, {'grade': [['aviso', None], ['consentimento', 'ref:pessoa'], ['ref:solicitacao', 'ref:candidatura'], [None, 'anonimizacao']],
         'ligacoes': [('e1', 'aviso', 'consentimento'),
                      ('e2', 'pessoa', 'consentimento'),
                      ('e3', 'consentimento', 'candidatura', {'lados': ('B', 'T'), 'ponto_origem': (0.85, 1)}),
                      ('e4', 'consentimento', 'solicitacao', {'lados': ('B', 'T')}),
                      ('e14', 'anonimizacao', 'anonimizacao', laco('anonimizacao'))],
         'notas': ['n3']}),
    (5, {'grade': [['solicitacao', 'campanha'], ['evento', 'recurso']],
         'ligacoes': [('e10', 'solicitacao', 'campanha'), ('e11', 'solicitacao', 'evento'), ('e12', 'campanha', 'recurso')]}),
    (6, {'grade': [['conteudoinst', 'noticia'], ['imageminst', 'item']],
         'ligacoes': [('e13', 'conteudoinst', 'imageminst')]}),
]
gravar(dom, gerar(dom, DOM, gx=150, gy0=90))

def contorno(a, b):
    """De a até o lado direito de b, por fora, pela direita."""
    def pontos(pos):
        ax, ay, aw, ah, _ = pos[a]
        bx, by, bw, bh, _ = pos[b]
        x = max(ax + aw, bx + bw) + 45
        return [(x, ay + ah / 2), (x, by + 0.8 * bh)]
    return pontos


# ---------------------------------------------------------------- Classes de projeto
pro = Pagina(raiz + '/docs/diagrama-classes-projeto.drawio', 'projeto')
PRO = [
    (1, {'grade': [['pessoa', 'auditoria'], ['papel', 'conta']],
         'ligacoes': [('projeto_e4', 'pessoa', 'papel'), ('projeto_e53b', 'auditoria', 'pessoa'),
                      ('projeto_e53', 'auditoria', 'conta')],
         'notas': ['n0', 'n3']}),
    (2, {'grade': [['ref:pessoa', None], ['candidatura', 'triavel'], ['cand_func', 'cand_vol'], ['ref:arquivo', None]],
         'ligacoes': [('projeto_e26', 'candidatura', 'pessoa'), ('projeto_e22', 'candidatura', 'triavel'),
                      ('projeto_e25', 'cand_func', 'candidatura', {'lados': ('T', 'B')}),
                      ('projeto_e24', 'cand_vol', 'candidatura', {'lados': ('T', 'B')}),
                      ('projeto_e29', 'cand_func', 'arquivo')]}),
    (3, {'grade': [['ref:pessoa', 'doacao'], [None, 'chave']],
         'ligacoes': [('projeto_e7', 'pessoa', 'doacao')]}),
    (4, {'grade': [['aviso', None], ['consentimento', 'ref:pessoa'], ['ref:solicitacao', 'ref:candidatura'], [None, 'anon']],
         'ligacoes': [('projeto_e19', 'consentimento', 'aviso'),
                      ('projeto_e10', 'pessoa', 'consentimento'),
                      ('projeto_e13', 'candidatura', 'consentimento', {'lados': ('T', 'B'), 'ponto_destino': (0.85, 1)}),
                      ('projeto_e16', 'solicitacao', 'consentimento', {'lados': ('T', 'B')}),
                      ('projeto_e50', 'anon', 'anon', laco('anon'))]}),
    (5, {'grade': [['solicitacao', 'ref:triavel'], ['campanha', 'evento'], ['recurso', None]],
         'ligacoes': [('projeto_e23', 'solicitacao', 'triavel'), ('projeto_e44', 'campanha', 'solicitacao'),
                      ('projeto_e41', 'evento', 'solicitacao', {'lados': ('T', 'R'), 'ponto_destino': (1, 0.9)}),
                      ('projeto_e47', 'campanha', 'recurso')]}),
    (6, {'grade': [['conteudo', 'noticia'], ['imagem', 'ref:arquivo'], ['item', None]],
         'ligacoes': [('projeto_e38', 'conteudo', 'imagem'), ('projeto_e35', 'imagem', 'arquivo'),
                      ('projeto_e32', 'noticia', 'arquivo')]}),
    (7, {'grade': [['ref:pessoa', 'ref:cand_func'], ['token', 'arquivo'], ['falha', 'ref:imagem'], ['config', 'ref:noticia']],
         'ligacoes': [('projeto_e1', 'pessoa', 'token'), ('projeto_e29', 'cand_func', 'arquivo'),
                      ('projeto_e35', 'imagem', 'arquivo'),
                      ('projeto_e32', 'noticia', 'arquivo', {'lados': ('R', 'R'), 'ponto_destino': (1, 0.8), 'pontos': contorno('noticia', 'arquivo')})]}),
]
gravar(pro, gerar(pro, PRO, gx=150, gy0=90))
print('ok')
