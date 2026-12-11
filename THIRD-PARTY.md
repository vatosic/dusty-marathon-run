# Чужие материалы в игре и их лицензии

| Что | Где лежит | Лицензия | Источник |
|---|---|---|---|
| Three.js r149 | `part1-design-graphics/vendor/three.min.js` | MIT | github.com/mrdoob/three.js |
| Шрифты Rubik и Rubik Dirt | `part1-design-graphics/fonts/` | SIL Open Font License 1.1 | Google Fonts; те же файлы, что на dustydumbbells.ru (Rubik Dirt урезан до нужных символов) |
| Тело человека (сетка, скелет, веса, формы) | `part1-design-graphics/human.js` | CC0 | MakeHuman, makehumancommunity.org — запечено `tools/bake_human.py` |
| Голоса: выкрики болельщиков и ликование толпы на заставке | `part2-logic-tech/shouts.js` | речь синтезирована для игры; голоса Piper `ru_RU-denis-medium` и `ru_RU-dmitri-medium` — данные CC0 (по карточкам моделей), сами модели в `rhasspy/piper-voices` — MIT | Piper (github.com/rhasspy/piper, OHF-Voice/piper1-gpl), голоса — из выпусков github.com/k2-fsa/sherpa-onnx; сделано `part2-logic-tech/tools/make_shouts.py` |

Про голоса: это синтез речи, а не записи живых людей. Обе модели, по их карточкам, обучены на данных NabuCasa/voice-datasets
(CC0) и дообучены от английского голоса lessac. Голоса `irina` (лицензия не указана) и `ruslan` (CC BY-NC-SA) не использованы.
Сам синтезатор Piper (GPL-3.0) и модели в игру не входят — только готовый звук. Ликование толпы на заставке собрано из тех же
синтезированных голосов; запись настоящего стадиона заказчик просил скачать из интернета — когда появится файл с понятной
лицензией, он встанет на место `D.INTRO_CROWD`, и сюда нужно дописать его источник и лицензию.

Всё остальное (код, текстуры, остальной звук — синтез Web Audio, модели города и предметов) сделано для игры и чужих материалов не содержит.
