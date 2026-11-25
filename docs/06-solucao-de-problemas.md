# Solução de problemas

## O hub não se conecta ao Wi-Fi

1. Confirme que a senha está correta e que a rede não usa portal cativo.
2. Aproxime o hub do roteador durante a configuração.
3. Se o roteador usa o mesmo nome de rede para 2,4 GHz e 5 GHz (band steering) e a conexão falha, crie temporariamente uma rede só de 2,4 GHz.
4. Como alternativa, use o cabo Ethernet incluído na caixa.

## Um dispositivo aparece como "offline" no app

Verifique se o dispositivo está ligado e dentro do alcance (até 10 metros do hub ou de um repetidor Zigbee). Desligue e ligue o dispositivo. Se continuar offline, remova-o do app e pareie novamente.

## As automações não estão disparando

Confira se a automação está ativada (botão verde na lista de automações) e se o fuso horário da casa está correto em **Configurações > Casa > Fuso horário**. Automações que dependem de localização exigem que a permissão de localização do Zenit App esteja como "Sempre permitir".

## A Alexa ou o Google Assistente não encontram os dispositivos

Na seção **Integrações** do Zenit App, toque em **Sincronizar dispositivos**. Depois peça ao assistente de voz: "descobrir dispositivos". Dispositivos renomeados no Zenit App só são atualizados no assistente após uma nova sincronização.

## O LED está vermelho fixo

O hub perdeu a conexão com a internet. As automações locais continuam funcionando. Reinicie o roteador e aguarde até 2 minutos. Se o problema continuar, faça o reset de rede segurando o botão de reset por 3 segundos (não confundir com o reset de fábrica, que exige 10 segundos).
