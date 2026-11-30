// Included in a temporary copy of the pinned GTOpen preflop module by
// generate_preflop_charts.py. The production solver and save are read-only.
use super::{equity, CheckpointNeeds, PreflopSolver, KIND_ACTION, NUM_CLASSES};
use std::sync::Arc;

pub fn extract(save: &str) -> Result<serde_json::Value, String> {
    let equity = equity::EquityTable::load_or_build("cache/preflop_eq169.bin", 20_000);
    let solver = PreflopSolver::load_game(save, Arc::new(equity))?;
    // With no blockers the same opponent mass normalizes every hand. A
    // card-removal game needs class-dependent normalization.
    if solver.cfg.card_removal || solver.cfg.icm.is_some() {
        return Err("exporter requires an independent-class chip-EV game".into());
    }
    let mut rows = Vec::new();
    let mut paths = vec![Vec::new()];
    while let Some(path) = paths.pop() {
        let (node, mut reaches) = solver.walk(&path)?;
        let state = &solver.nodes[node];
        if state.kind != KIND_ACTION { continue; }
        let actor = state.actor as usize;
        let strategy = solver.average_strategy(node);
        // Normalize each seat before the engine evaluates the selected
        // action. This avoids underflow on small branches. The engine's
        // checkpoint returns counterfactual per-hand payoffs; only the
        // other seats' masses enter this player's payoff.
        let own_mass = reaches[actor].iter().sum::<f32>();
        if own_mass <= 0.0 || reaches.iter().any(|row| row.iter().sum::<f32>() <= 0.0) {
            continue;
        }
        for weights in &mut reaches {
            let mass = weights.iter().sum::<f32>();
            for w in weights { *w /= mass; }
        }
        let other_mass: f64 = reaches.iter().enumerate().filter(|(p, _)| *p != actor)
            .map(|(_, row)| row.iter().sum::<f32>() as f64).product();
        let mut actions = Vec::new();
        for a in 0..state.actions.len() {
            let mut child_reach = reaches.clone();
            for h in 0..NUM_CLASSES {
                child_reach[actor][h] *= strategy[a * NUM_CLASSES + h];
            }
            let child = solver.children[state.child_start as usize + a] as usize;
            let values = solver.traverse_checkpoint(child, actor, &mut child_reach, 2,
                CheckpointNeeds {br: false, avg: true}, 0)
                .and_then(|v| v.avg).ok_or("incomplete policy evaluation")?;
            let values: Vec<f64> = values.into_iter().map(|v| f64::from(v) / other_mass).collect();
            if values.iter().any(|v| !v.is_finite()) { return Err("nonfinite action value".into()); }
            if state.actions[a].kind == "fold" && values.iter().any(|v| (*v + state.invested[actor]).abs() > 0.0002) {
                return Err("fold value inconsistent with the actor's investment".into());
            }
            actions.push(values);
            let mut next = path.clone();
            next.push(a);
            paths.push(next);
        }
        let view = solver.node_view(&path)?;
        rows.push(serde_json::json!({"path":path, "view":view, "action_evs":actions}));
    }
    Ok(serde_json::json!({"iteration":solver.iteration,"rows":rows,
        "hands":(0..NUM_CLASSES).map(equity::class_label).collect::<Vec<_>>()}))
}
