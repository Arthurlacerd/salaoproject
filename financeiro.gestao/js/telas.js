// Mapa de rotas → telas. Cada tela recebe o contexto (configuração, hoje, mês em foco) e devolve um nó do DOM.
import * as Inicio from "./ui/dashboard.js";
import * as Receitas from "./ui/receitas.js";
import * as Despesas from "./ui/despesas.js";
import * as Orcamento from "./ui/orcamento.js";
import * as Metas from "./ui/metas.js";
import * as Relatorios from "./ui/relatorios.js";
import * as Historico from "./ui/historico.js";
import * as Config from "./ui/configuracoes.js";
import * as Categorias from "./ui/categorias.js";
import * as Backup from "./ui/backup.js";
import * as Diagnostico from "./ui/diagnostico.js";

export function registrarTelas(registrar) {
  registrar("inicio", Inicio.render);
  registrar("receitas", Receitas.render);
  registrar("despesas", Despesas.render);
  registrar("orcamento", Orcamento.render);
  registrar("metas", Metas.render);
  registrar("relatorios", Relatorios.render);
  registrar("historico", Historico.render);
  registrar("configuracoes", Config.render);
  registrar("configuracoes/categorias", Categorias.render);
  registrar("configuracoes/backup", Backup.render);
  registrar("configuracoes/diagnostico", Diagnostico.render);
  registrar("configuracoes/sobre", Config.renderSobre);
}
