
function traducirPush(tipo, idioma = 'es', datos = {}) {
  const en = idioma === 'en';
  const desafio = datos.desafio || (en ? 'your challenge' : 'tu desaf?o');

  switch (tipo) {
    case 'completado':
      return en
        ? {
            title: '?? You did it!',
            body: `Congratulations! You completed ${desafio}. Our team will process your order in the coming business days.`
          }
        : {
            title: '?? ?Lo lograste!',
            body: `?Lo lograste! Completaste ${desafio}. Nuestro equipo procesar? tu pedido en los pr?ximos d?as h?biles.`
          };

    case 'direccion':
      return en
        ? {
            title: '?? Almost there!',
            body: 'Add your shipping address in Profile so your medal can be shipped without delays.'
          }
        : {
            title: '?? ?Ya casi lleg?s!',
            body: 'Acordate de cargar tu direcci?n de env?o en el Perfil para evitar demoras.'
          };

    case 'mitad':
      return en
        ? {
            title: '? Halfway there!',
            body: `You completed 50% of ${desafio}. Keep going!`
          }
        : {
            title: '? ?Mitad del camino!',
            body: `Completaste el 50% de ${desafio}. ?Segu? as?!`
          };

    default:
      return null;
  }
}

module.exports = { traducirPush };
