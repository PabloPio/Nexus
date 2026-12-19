// Exportador Open XML (.xlsx) sem dependências: ZIP sem compressão, UTF-8.
// Nomes e textos sempre são inlineStr, nunca fórmulas executáveis.
const enc=new TextEncoder();
const xml=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');
const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
const crcTable=Uint32Array.from({length:256},(_,n)=>{
    for(let i=0;i<8;i++) n=(n&1)?0xedb88320^(n>>>1):n>>>1;
    return n>>>0;
});
function crc32(bytes){let crc=0xffffffff;for(const b of bytes)crc=(crc>>>8)^crcTable[(crc^b)&255];return (crc^0xffffffff)>>>0;}
function zip(arquivos){
    const locais=[],diretorio=[];let pos=0,dirLen=0;
    for(const [nome,conteudo] of arquivos){
        const nomeBytes=enc.encode(nome),data=enc.encode(conteudo),crc=crc32(data);
        const local=new Uint8Array(30+nomeBytes.length),d=new DataView(local.buffer);
        d.setUint32(0,0x04034b50,true);d.setUint16(4,20,true);d.setUint16(6,0x800,true);d.setUint16(12,0x21,true);
        d.setUint32(14,crc,true);d.setUint32(18,data.length,true);d.setUint32(22,data.length,true);d.setUint16(26,nomeBytes.length,true);local.set(nomeBytes,30);
        const central=new Uint8Array(46+nomeBytes.length),c=new DataView(central.buffer);
        c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);c.setUint16(14,0x21,true);
        c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,nomeBytes.length,true);c.setUint32(42,pos,true);central.set(nomeBytes,46);
        locais.push(local,data);diretorio.push(central);pos+=local.length+data.length;dirLen+=central.length;
    }
    const fim=new Uint8Array(22),d=new DataView(fim.buffer);
    d.setUint32(0,0x06054b50,true);d.setUint16(8,arquivos.length,true);d.setUint16(10,arquivos.length,true);d.setUint32(12,dirLen,true);d.setUint32(16,pos,true);
    const resultado=new Uint8Array(pos+dirLen+22);let off=0;
    for(const parte of [...locais,...diretorio,fim]){resultado.set(parte,off);off+=parte.length;}
    return resultado;
}
function letra(i){let s='';for(i++;i>0;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;}
function celula(ref,v,tipo,header=false){
    if(v===null||v===undefined)return '<c r="'+ref+'"/>';
    if(typeof v==='number'&&Number.isFinite(v)){
        const estilo=tipo==='money'?2:tipo==='percent'?3:tipo==='number'?4:2;
        return '<c r="'+ref+'" s="'+estilo+'"><v>'+v+'</v></c>';
    }
    return '<c r="'+ref+'" s="'+(header?1:0)+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
}
function planilha(s){
    const cols=s.colunas.map((c,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+(i===0?40:c.tipo==='text'?26:21)+'" customWidth="1"/>').join('');
    const rows=[s.colunas.map(c=>c.label),...s.linhas];
    const linhas=rows.map((row,i)=>'<row r="'+(i+1)+'">'+s.colunas.map((c,j)=>celula(letra(j)+(i+1),row[j],c.tipo,i===0)).join('')+'</row>').join('');
    return decl+'<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+cols+'</cols><sheetData>'+linhas+'</sheetData><autoFilter ref="A1:'+letra(s.colunas.length-1)+rows.length+'"/></worksheet>';
}
const estilos=decl+'<styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF285BE8"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
export function gerarXlsx(secoes){
    const overrides=secoes.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('');
    const sheets=secoes.map((s,i)=>'<sheet name="'+xml(s.nome)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('');
    const rels=secoes.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('');
    return zip([
      ['[Content_Types].xml',decl+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+overrides+'</Types>'],
      ['_rels/.rels',decl+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml',decl+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><bookViews><workbookView/></bookViews><sheets>'+sheets+'</sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels',decl+'<Relationships xmlns="'+pkg+'">'+rels+'<Relationship Id="rId'+(secoes.length+1)+'" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml',estilos],
      ...secoes.map((s,i)=>['xl/worksheets/sheet'+(i+1)+'.xml',planilha(s)])
    ]);
}
export function baixarXlsx(secoes,arquivo){
    const dados=gerarXlsx(secoes);
    const url=URL.createObjectURL(new Blob([dados],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    const link=document.createElement('a');link.href=url;link.download=arquivo;document.body.appendChild(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
}
