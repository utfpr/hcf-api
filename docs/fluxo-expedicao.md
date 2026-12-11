```mermaid
flowchart TB
    subgraph T1 ["1. Cadastro de expedições"]
        direction TB
        A1["Listagem de expedições"] --> A2["Clicar em Adicionar (+)<br/><i>Disponível para curador ou operador</i>"]
        A2 --> A3["Tela: Nova expedição"]
        A3 --> A4["Preencher dados da expedição:<br/>• Data de início e fim<br/>• Destino • Descrição • Participantes"]
        A3 -.-> A_CANC["Cancelar"] --> A_RET["Retornar à listagem"]
        A4 --> A5["Configurar Rota (opcional):<br/>• Adicionar cidades • Locais de coleta<br/>• Organizar ou remover cidades"]
        A5 --> A6["Clicar em Salvar"] --> A7["Enviar os dados para cadastro"]
        A7 --> A8{"Cadastro realizado<br/>com sucesso?"}
        A8 -- "SIM" --> A9["Mensagem de sucesso"] --> A_RET
        A8 -- "NÃO" --> A10["Mensagem de erro:<br/>Verificar dados e tentar novamente"] --> A4
    end

    subgraph T2 ["2. Ver expedições"]
        direction LR
        B1["Seção expedições -><br/>gerenciamento"] --> B2["Selecione a expedição"]
        B2 --> B3["Explore os detalhes<br/>da expedição"]
        B3 --> B4["Caso uma evidência tenha áudio,<br/>clique em transcrever / ver transcrição"]
        B4 --> B5["Explore os detalhes<br/>da expedição"]
    end

    subgraph T3 ["3. Acessar o app e consultar expedições"]
        direction LR
        C1["Tela de login"] -- "Inserir email e senha" --> C2["Tela principal<br/>(Mostra expedições ativas)"]
        C2 -- "Botão 'Ver todas'" --> C3["Tela com todas expedições"]
        C3 -- "Selecionar uma<br/>expedição da lista" --> C4["Tela detalhada da expedição"]
        C4 --> C5["Aba de registros:<br/>Coletas, evidências e diários"]
        C4 --> C6["Aba de lembretes:<br/>Lembretes cadastrados"]
    end

    subgraph T4 ["4. Adicionar evidências"]
        direction LR
        D_INI((Início)) --> D1["Abrir app"] --> D2["Acessar expedições"] --> D3["Selecionar expedição"] --> D4["Detalhes da expedição"] --> D5["Escolher tipo de registro"]
        D5 --> D6["Coleta"] --> D7["Nº da coleta"] --> D8["Família e local"] --> D9["Mais detalhes (opcional)"] --> D10["Multimídia e observações"]
        D5 --> D11["Diário"] --> D12["Multimídia"] --> D13["Descrição"]
        D10 --> D14["Salvar registro no aparelho"]
        D13 --> D14
        D14 --> D15["Sincronizar"] --> D16["Enviar dados e arquivos à API"] --> D_FIM((Fim))
    end

    subgraph T5 ["5. Criar e consultar lembretes no app"]
        direction TB
        subgraph T5A ["A. Criar um lembrete"]
            direction LR
            E1["1. Detalhe da expedição<br/><i>Toca no + e escolhe 'Lembrete'<br/>(oculto se finalizada)</i>"] --> E2["2. Formulário do lembrete<br/><i>Local e data obrigatórios</i>"]
            E2 --> E3{"3. Dados válidos?"}
            E3 -- "sim" --> E4["4. Salvar Lembrete<br/><i>Grava offline; não editável</i>"] --> E5["5. Sincronizar<br/><i>Envia à API</i>"]
            E3 -- "não" --> E_ERR["Erro no formulário<br/><i>Local vazio / data inválida ou passada</i>"] -- "corrige e salva" --> E2
        end

        subgraph T5B ["B. Consultar lembretes"]
            direction LR
            F1["Caminho 1: Detalhe da expedição"] --> F2["Aba 'Lembretes (N)'"]
            G1["Caminho 2: Menu ☰ → Todos Lembretes"] --> G2["Filtro por período<br/><i>Próximos · 7 dias · Vencidos · Todos</i>"] --> G3["Lista de lembretes<br/><i>Scroll infinito / puxar atualiza</i>"]
            F2 --> H1["Card do lembrete<br/><i>Selo, nome científico/família,<br/>data, local, fotos (só visualização)</i>"]
            G3 --> H1
        end

        E5 -. "selo muda de 'no aparelho'<br/>para 'Lembrete #id'" .-> H1
    end

    T1 ~~~ T2 ~~~ T3 ~~~ T4 ~~~ T5
```
