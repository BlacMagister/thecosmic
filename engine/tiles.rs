// rustc --crate-type=cdylib --target wasm32-unknown-unknown -O -C panic=abort engine/tiles.rs -o site/tiles.wasm
#![no_std]
#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! { core::arch::wasm32::unreachable() }

// Return the finest level covering the viewport plus a margin in a 4x4 atlas.
#[no_mangle]
pub extern "C" fn level(width: f64, height: f64) -> u32 {
    let mut l = 3;
    while l < 11 && width.max(height) <= 2.85 * 288.0 / (2u32 << l) as f64 {
        l += 1;
    }
    l
}

// Pack 16 tile indices into a u64, nearest visible tile first.
#[no_mangle]
pub extern "C" fn order(x:f64,y:f64,rx:f64,ry:f64) -> u64 {
    let mut scores = [0.;16];
    let mut indices = [0u64;16];
    for i in 0..16 {
        let dx = ((i%4) as f64 + 0.5 - x).abs();
        let dy = ((i/4) as f64 + 0.5 - y).abs();
        let score = dx*dx + dy*dy + if dx>rx+0.6 || dy>ry+0.6 { 100. } else { 0. };
        let mut j=i;
        while j>0 && scores[j-1]>score {
            indices[j]=indices[j-1];
            scores[j]=scores[j-1];
            j-=1;
        }
        scores[j]=score;
        indices[j]=i as u64;
    }
    indices.iter().rev().fold(0,|a,b| (a<<4)|b)
}
