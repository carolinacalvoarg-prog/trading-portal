/** Indicador para TradingView (Pine v6). Dibuja la línea que arma `src/lib/tv-line.ts`. */
export const INDICATOR = `//@version=6
indicator("Muros del Nasdaq", overlay = true, max_lines_count = 20, max_labels_count = 20)

linea = input.string("", "Línea del día", tooltip = "Copiala de la sección Muros del portal. Los niveles vienen en QQQ y se pasan solos al precio de este gráfico.")
verOtros = input.bool(true, "Mostrar otros niveles")
colMuro = input.color(#0ea5e9, "Muro")
colSuelo = input.color(#ef4444, "Suelo")
colCambio = input.color(#a1a1aa, "Cambio de régimen")
colOtros = input.color(color.new(#a1a1aa, 50), "Otros niveles")

// Valor de una clave de la línea, por ejemplo "CW" en "CW=680;PW=675".
valor(string clave) =>
    string res = ""
    for parte in str.split(str.replace_all(linea, " ", ""), ";")
        kv = str.split(parte, "=")
        if array.size(kv) == 2 and array.get(kv, 0) == clave
            res := array.get(kv, 1)
    res

// Relación entre este gráfico y QQQ: mediana de las últimas 30 velas en las que operaron los dos.
qqq = request.security(ticker.new("NASDAQ", "QQQ", session.extended), timeframe.period, close, gaps = barmerge.gaps_on)
var ratios = array.new_float()
if barstate.isconfirmed and not na(qqq)
    array.push(ratios, close / qqq)
    if array.size(ratios) > 30
        array.shift(ratios)
esQqq = syminfo.ticker == "QQQ"
ratio = esQqq ? 1.0 : array.median(ratios)

var dibujadas = array.new_line()
var textos = array.new_label()

dibujar(float nivel, string nombre, color col, string estilo) =>
    if not na(nivel) and not na(ratio)
        precio = math.round_to_mintick(nivel * ratio)
        array.push(dibujadas, line.new(bar_index - 1, precio, bar_index, precio, extend = extend.both, color = col, style = estilo))
        array.push(textos, label.new(bar_index + 5, precio, nombre + " " + str.tostring(precio, format.mintick), style = label.style_none, textcolor = col, size = size.small))

if barstate.islast
    while array.size(dibujadas) > 0
        line.delete(array.pop(dibujadas))
    while array.size(textos) > 0
        label.delete(array.pop(textos))
    dibujar(str.tonumber(valor("CW")), "Muro", colMuro, line.style_solid)
    dibujar(str.tonumber(valor("PW")), "Suelo", colSuelo, line.style_solid)
    dibujar(str.tonumber(valor("FLIP")), "Cambio", colCambio, line.style_dashed)
    if verOtros
        for otro in str.split(valor("G"), ",")
            dibujar(str.tonumber(otro), "Nivel", colOtros, line.style_dotted)

// Aviso si falta la línea o si es de otro día.
var aviso = table.new(position.top_right, 1, 1)
if barstate.islast
    dia = valor("D")
    hoy = str.format_time(timenow, "yyyyMMdd", "America/New_York")
    mensaje = linea == "" ? "Pegá la línea del día en la configuración" : dia != hoy ? "Muros de otro día: pegá la línea de hoy" : na(ratio) ? "Sin datos de QQQ para convertir" : ""
    table.cell(aviso, 0, 0, mensaje, text_color = color.orange, text_size = size.small)
`;
